import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import { toCents } from "../../../core/domain/money.js";
import type { ListingSettingsPatch, ListingSettingsRepository } from "../../../core/ports/listing-settings-repository.js";
import { normalizeSku } from "../../../core/ports/product-repository.js";
import {
    loadListingSheets,
    syncListingSheets,
    type ListingSheetDeps,
    type SyncListingSheetsDeps,
} from "../../../core/use-cases/listing-sheets.js";
import { createVerifyAuth } from "../auth.js";

// Rates travel as fractions (0.16 = 16%), like everywhere else in the API.
const rate = z.number().min(0).max(0.9999);
const cents = z.number().int().min(0).max(100_000_000).transform((value) => toCents(value));
const mlbSchema = z
    .string()
    .transform((value) => value.trim().toUpperCase().replace(/[\s-]/g, ""))
    .pipe(z.string().regex(/^MLB\d+$/));

const patchFields = {
    taxRate: rate.nullable().optional(),
    floorMarginPct: rate.nullable().optional(),
    targetMarginPct: rate.nullable().optional(),
    extraCost: cents.optional(),
    freightOverride: cents.nullable().optional(),
};

const marginsInOrder = (patch: { floorMarginPct?: number | null; targetMarginPct?: number | null }) =>
    patch.floorMarginPct == null || patch.targetMarginPct == null || patch.targetMarginPct >= patch.floorMarginPct;
const marginsMessage = { message: "targetMarginPct must be >= floorMarginPct", path: ["targetMarginPct"] };

const patchSchema = z
    .object({
        // Either explicit listings, or every listing of one type (e.g. "imposto de todos os Premium").
        mlbs: z.array(mlbSchema).min(1).max(5000).optional(),
        listingType: z.enum(["gold_special", "gold_pro"]).optional(),
        ...patchFields,
    })
    .refine((body) => (body.mlbs ? 1 : 0) + (body.listingType ? 1 : 0) === 1, { message: "give mlbs or listingType", path: ["mlbs"] })
    .refine(marginsInOrder, marginsMessage);

const importSchema = z.object({
    rows: z
        .array(z.object({ mlb: mlbSchema, ...patchFields }).refine(marginsInOrder, marginsMessage))
        .min(1)
        .max(5000),
});

const componentsSchema = z.object({
    components: z
        .array(z.object({ sku: z.string().trim().min(1).max(120).transform(normalizeSku), quantity: z.number().int().min(1).max(1000) }))
        .max(50),
});

function toPatch(body: ListingSettingsPatch & Record<string, unknown>): ListingSettingsPatch {
    const patch: ListingSettingsPatch = {};
    if (body.taxRate !== undefined) patch.taxRate = body.taxRate;
    if (body.floorMarginPct !== undefined) patch.floorMarginPct = body.floorMarginPct;
    if (body.targetMarginPct !== undefined) patch.targetMarginPct = body.targetMarginPct;
    if (body.extraCost !== undefined) patch.extraCost = body.extraCost;
    if (body.freightOverride !== undefined) patch.freightOverride = body.freightOverride;
    return patch;
}

/** The listing's own sheet ("CPF do anúncio"): read, sync from ML, edit in bulk, compose. */
export function registerListingSheetRoutes(
    app: FastifyInstance,
    deps: ListingSheetDeps &
        SyncListingSheetsDeps & { listingSettingsRepository: ListingSettingsRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    const repository = deps.listingSettingsRepository;

    app.get("/listing-sheets", { preHandler: verifyAuth }, async (request) => {
        const [sheets, settings] = await Promise.all([loadListingSheets(deps, request.userId!), repository.list(request.userId!)]);
        const synced = settings.map((row) => row.syncedAt?.getTime() ?? 0);
        const lastSyncedAt = synced.length > 0 && Math.max(...synced) > 0 ? new Date(Math.max(...synced)) : null;
        const priceByMlb = new Map(settings.map((row) => [row.mlb, row.price]));
        return {
            lastSyncedAt,
            sheets: [...sheets.values()].map((sheet) => ({ ...sheet, price: priceByMlb.get(sheet.mlb) ?? null })),
        };
    });

    app.post("/listing-sheets/sync", { preHandler: verifyAuth }, async (request) => {
        return syncListingSheets(deps, request.userId!);
    });

    app.patch("/listing-sheets", { preHandler: verifyAuth }, async (request) => {
        const body = patchSchema.parse(request.body);
        let mlbs = body.mlbs ?? [];
        if (body.listingType) {
            const sheets = await loadListingSheets(deps, request.userId!);
            mlbs = [...sheets.values()].filter((sheet) => sheet.listingType === body.listingType).map((sheet) => sheet.mlb);
        }
        const updated = await repository.patch(request.userId!, mlbs, toPatch(body));
        return { updated };
    });

    app.post("/listing-sheets/import", { preHandler: verifyAuth }, async (request) => {
        const { rows } = importSchema.parse(request.body);
        // Rows sharing the same values go in one statement: a sheet is usually a handful of
        // tax/margin combinations repeated over hundreds of listings.
        const groups = new Map<string, { patch: ListingSettingsPatch; mlbs: string[] }>();
        for (const row of rows) {
            const patch = toPatch(row);
            const key = JSON.stringify(patch);
            const group = groups.get(key) ?? { patch, mlbs: [] };
            group.mlbs.push(row.mlb);
            groups.set(key, group);
        }
        let updated = 0;
        for (const group of groups.values()) updated += await repository.patch(request.userId!, group.mlbs, group.patch);
        return { updated };
    });

    app.put<{ Params: { mlb: string } }>("/listing-sheets/:mlb/components", { preHandler: verifyAuth }, async (request) => {
        const mlb = mlbSchema.parse(request.params.mlb);
        const { components } = componentsSchema.parse(request.body);
        await repository.setComponents(request.userId!, mlb, components);
        return { mlb, components };
    });
}
