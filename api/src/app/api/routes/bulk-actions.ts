import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { BulkExitDeps } from "../../../core/use-cases/bulk-exit-dry-run.js";
import { bulkExitDryRun } from "../../../core/use-cases/bulk-exit-dry-run.js";
import { bulkExitConfirm } from "../../../core/use-cases/bulk-exit-confirm.js";
import { createVerifyAuth } from "../auth.js";

const bulkExitBodySchema = z.object({
    mlbs: z.array(z.string().min(1)).min(1),
});

export function registerBulkActionsRoutes(
    app: FastifyInstance,
    deps: BulkExitDeps,
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.post("/bulk-exit/dry-run", { preHandler: verifyAuth }, async (request) => {
        const { mlbs } = bulkExitBodySchema.parse(request.body);
        return bulkExitDryRun({ userId: request.userId!, mlbs }, deps);
    });

    app.post("/bulk-exit/confirm", { preHandler: verifyAuth }, async (request) => {
        const { mlbs } = bulkExitBodySchema.parse(request.body);
        return bulkExitConfirm({ userId: request.userId!, mlbs }, deps);
    });
}
