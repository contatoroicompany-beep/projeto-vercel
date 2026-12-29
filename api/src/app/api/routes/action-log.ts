import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { AuditLogRepository } from "../../../core/ports/audit-log-repository.js";
import { explainAction } from "../../../core/use-cases/explain-action.js";
import { createVerifyAuth } from "../auth.js";

const DEFAULT_LIMIT = 50;
const MAX_LIMIT = 200;

const listQuerySchema = z.object({
    limit: z.coerce.number().int().positive().max(MAX_LIMIT).optional(),
});

export function registerActionLogRoutes(
    app: FastifyInstance,
    deps: { auditLogRepository: AuditLogRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { limit?: string } }>(
        "/action-log",
        { preHandler: verifyAuth },
        async (request) => {
            const { limit } = listQuerySchema.parse(request.query);
            const records = await deps.auditLogRepository.listForUser(request.userId!, limit ?? DEFAULT_LIMIT);
            return records.map((record) => ({ ...record, explanation: explainAction(record) }));
        },
    );
}
