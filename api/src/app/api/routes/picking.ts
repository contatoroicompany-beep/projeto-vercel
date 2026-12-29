import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import {
    confirmPicking,
    fetchShippingLabel,
    listPickingQueue,
    PickingError,
    undoPicking,
    type PickingDeps,
} from "../../../core/use-cases/picking.js";
import { createVerifyAuth } from "../auth.js";

const idSchema = z.string().trim().regex(/^\d{5,25}$/, "invalid id");
const confirmSchema = z.object({
    shipmentId: idSchema,
    orderIds: z.array(idSchema).min(1).max(50),
    pickedBy: z.string().trim().max(80).nullable().default(null),
    // The ML account that sold the shipment (from the queue); unknown → each account is tried.
    mlUserId: idSchema.nullable().optional(),
});
const undoSchema = confirmSchema.omit({ pickedBy: true });

export function registerPickingRoutes(
    app: FastifyInstance,
    deps: PickingDeps,
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    const pickingFailure = (error: unknown) => {
        if (error instanceof PickingError) {
            return { status: error.code === "order_mismatch" ? 400 : 409, body: { error: error.code, message: error.message } };
        }
        return null;
    };

    app.get("/picking/queue", { preHandler: verifyAuth }, async (request) => {
        return listPickingQueue(deps, request.userId!);
    });

    app.get("/picking/recent", { preHandler: verifyAuth }, async (request) => {
        return deps.pickingRepository.listRecent(request.userId!, 50);
    });

    app.post("/picking/confirm", { preHandler: verifyAuth }, async (request, reply) => {
        const input = confirmSchema.parse(request.body ?? {});
        try {
            return await confirmPicking(deps, request.userId!, input);
        } catch (error) {
            const failure = pickingFailure(error);
            if (failure) return reply.status(failure.status).send(failure.body);
            throw error;
        }
    });

    app.post("/picking/undo", { preHandler: verifyAuth }, async (request, reply) => {
        const input = undoSchema.parse(request.body ?? {});
        try {
            return await undoPicking(deps, request.userId!, input);
        } catch (error) {
            const failure = pickingFailure(error);
            if (failure) return reply.status(failure.status).send(failure.body);
            throw error;
        }
    });

    /** The official ML label, streamed through (PDF by default, ZPL zip for thermal printers). */
    app.get<{ Params: { shipmentId: string }; Querystring: { format?: string; mlUserId?: string } }>(
        "/picking/label/:shipmentId",
        { preHandler: verifyAuth },
        async (request, reply) => {
            const shipmentId = idSchema.parse(request.params.shipmentId);
            const format = request.query.format === "zpl2" ? "zpl2" : "pdf";
            const mlUserId = idSchema.nullable().catch(null).parse(request.query.mlUserId ?? null);
            const label = await fetchShippingLabel(deps, request.userId!, { shipmentId, format, mlUserId });
            return reply
                .header("Content-Type", label.contentType)
                .header("Content-Disposition", `inline; filename="etiqueta-${shipmentId}.${format === "pdf" ? "pdf" : "zip"}"`)
                .header("Cache-Control", "no-store")
                .send(label.body);
        },
    );
}
