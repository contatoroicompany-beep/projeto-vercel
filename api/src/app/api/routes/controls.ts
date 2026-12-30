import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { AccountControlsRepository } from "../../../core/ports/account-controls-repository.js";
import type { AuditLogRepository } from "../../../core/ports/audit-log-repository.js";
import { AuthenticationError } from "../../../core/domain/errors.js";
import { createVerifyAuth } from "../auth.js";

const setAutoSchema = z.object({
    autoEnabled: z.boolean(),
    dailyLimit: z.number().int().min(0).max(500).optional(),
});

const stopSchema = z.object({ reason: z.string().trim().max(300).optional() });

export function registerControlsRoutes(
    app: FastifyInstance,
    deps: { accountControlsRepository: AccountControlsRepository; auditLogRepository: Pick<AuditLogRepository, "record"> },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    const userOf = (userId: string | undefined): string => {
        if (!userId) throw new AuthenticationError("missing user");
        return userId;
    };

    /** Toda mudança de controle fica no histórico: quem (o usuário da sessão), quando e o que mudou. */
    const audit = (userId: string, change: string, detail: Record<string, unknown>) =>
        deps.auditLogRepository.record({
            userId,
            sweepId: null,
            scenarioId: null,
            mlb: "-",
            branch: "pending",
            action: "controls_changed",
            reason: change,
            request: detail,
            response: null,
        });

    app.get("/controls", { preHandler: verifyAuth }, async (request) => {
        const userId = userOf(request.userId);
        return deps.accountControlsRepository.get(userId);
    });

    /** Liga ou desliga o automático. Ligar é ato consciente: só com o corpo explícito. */
    app.put("/controls/auto", { preHandler: verifyAuth }, async (request, reply) => {
        const { autoEnabled, dailyLimit } = setAutoSchema.parse(request.body);
        const userId = userOf(request.userId);
        const updated = await deps.accountControlsRepository.setAuto(userId, { autoEnabled, dailyLimit });
        // Nada atualizado = há parada geral ligada (conferida no próprio UPDATE): retome primeiro.
        if (!updated) return reply.status(409).send({ error: "stopped_resume_first" });
        await audit(userId, autoEnabled ? "auto_on" : "auto_off", { autoEnabled, dailyLimit: updated.dailyLimit });
        return updated;
    });

    /** Parada geral: desliga o automático e segura a fila. */
    app.post("/controls/stop-all", { preHandler: verifyAuth }, async (request) => {
        const { reason } = stopSchema.parse(request.body ?? {});
        const userId = userOf(request.userId);
        const result = await deps.accountControlsRepository.stopAll(userId, reason ?? null);
        await audit(userId, "stop_all", { reason: reason ?? null });
        return result;
    });

    /** Retoma depois da parada. O automático continua desligado até alguém ligar. */
    app.post("/controls/resume", { preHandler: verifyAuth }, async (request) => {
        const userId = userOf(request.userId);
        const result = await deps.accountControlsRepository.resume(userId);
        await audit(userId, "resume", {});
        return result;
    });
}
