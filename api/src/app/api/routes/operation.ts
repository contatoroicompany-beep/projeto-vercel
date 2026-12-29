import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { DEFAULT_STATIONS, minutesToCutoff } from "../../../core/domain/capacity.js";
import { MLAccountNotLinkedError } from "../../../core/domain/errors.js";
import type { OperationSettingsRepository } from "../../../core/ports/operation-settings-repository.js";
import type { ProductRepository } from "../../../core/ports/product-repository.js";
import type { SalesRepository } from "../../../core/ports/sales-repository.js";
import type { ListingSheetDeps } from "../../../core/use-cases/listing-sheets.js";
import { computeOverview } from "../../../core/use-cases/overview.js";
import { listPickingQueue, type PickingDeps } from "../../../core/use-cases/picking.js";
import { createVerifyAuth } from "../auth.js";

const overviewQuerySchema = z
    .object({ from: z.iso.date(), to: z.iso.date() })
    .refine((q) => q.from <= q.to && Date.parse(q.to) - Date.parse(q.from) <= 400 * 24 * 60 * 60 * 1000, { message: "invalid period" });

const settingsSchema = z.object({
    stations: z
        .array(
            z.object({
                key: z.enum(["separacao", "embalagem", "expedicao"]),
                label: z.string().trim().min(1).max(60),
                people: z.number().int().min(0).max(200),
                hoursPerDay: z.number().min(0).max(24),
                ordersPerPersonHour: z.number().min(0).max(10_000),
            }),
        )
        .min(1)
        .max(3)
        .refine((stations) => new Set(stations.map((s) => s.key)).size === stations.length, { message: "duplicate station" }),
    pickupCutoff: z
        .string()
        .regex(/^([01]?\d|2[0-3]):[0-5]\d$/)
        .nullable(),
});

const DAY_START = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" });

/** The warehouse as an operation: the 3D overview, its capacity settings, and today's status. */
export function registerOperationRoutes(
    app: FastifyInstance,
    deps: ListingSheetDeps &
        PickingDeps & {
            salesRepository: SalesRepository;
            productRepository: ProductRepository;
            operationSettingsRepository: OperationSettingsRepository;
        },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: Record<string, string> }>("/overview", { preHandler: verifyAuth }, async (request) => {
        const query = overviewQuerySchema.parse(request.query);
        const from = new Date(`${query.from}T00:00:00-03:00`);
        const to = new Date(new Date(`${query.to}T00:00:00-03:00`).getTime() + 24 * 60 * 60 * 1000);
        return computeOverview(deps, request.userId!, { from, to });
    });

    app.get("/operation/settings", { preHandler: verifyAuth }, async (request) => {
        const saved = await deps.operationSettingsRepository.get(request.userId!);
        return saved ?? { stations: DEFAULT_STATIONS, pickupCutoff: null, updatedAt: null, estimated: true };
    });

    app.put("/operation/settings", { preHandler: verifyAuth }, async (request) => {
        const body = settingsSchema.parse(request.body ?? {});
        return deps.operationSettingsRepository.save(request.userId!, body);
    });

    /** Live: shipments still to pick (from ML), what was picked today, and time left to the pickup cutoff. */
    app.get("/operation/today", { preHandler: verifyAuth }, async (request) => {
        const now = new Date();
        const today = new Date(`${DAY_START.format(now)}T00:00:00-03:00`);
        const [settings, picked] = await Promise.all([
            deps.operationSettingsRepository.get(request.userId!),
            deps.pickingRepository.listPickedSince(request.userId!, today),
        ]);
        let pending: { shipments: number; units: number; oldest: Date | null } | null = null;
        try {
            const queue = await listPickingQueue(deps, request.userId!, now);
            pending = {
                shipments: queue.length,
                units: queue.reduce((total, item) => total + item.lines.reduce((sum, line) => sum + line.quantity, 0), 0),
                oldest: queue[0]?.orderedAt ?? null,
            };
        } catch (error) {
            // Without a linked account (or with ML down) the rest of the status still makes sense.
            if (!(error instanceof MLAccountNotLinkedError)) request.log.warn({ err: error }, "picking queue unavailable for today status");
        }
        const cutoff = settings?.pickupCutoff ?? null;
        return {
            pending,
            pickedToday: picked.length,
            labelsToday: picked.filter((row) => row.labelPrintedAt !== null).length,
            pickupCutoff: cutoff,
            minutesToCutoff: cutoff ? minutesToCutoff(cutoff, now) : null,
        };
    });
}
