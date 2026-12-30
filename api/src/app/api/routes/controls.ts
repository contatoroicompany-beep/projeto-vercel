import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { AccountControlsRepository } from "../../../core/ports/account-controls-repository.js";
import { AuthenticationError } from "../../../core/domain/errors.js";
import { createVerifyAuth } from "../auth.js";

const setAutoSchema = z.object({
    autoEnabled: z.boolean(),
    dailyLimit: z.number().int().min(0).max(500).optional(),
});

const stopSchema = z.object({ reason: z.string().trim().max(300).optional() });

export function registerControlsRoutes(
    app: FastifyInstance,
    deps: { accountControlsRepository: AccountControlsRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });
    const userOf = (userId: string | undefined): string => {
        if (!userId) throw new AuthenticationError("missing user");
        return userId;
    };

    app.get("/controls", { preHandler: verifyAuth }, async (request) => {
        const userId = userOf(request.userId);
        const controls = await deps.accountControlsRepository.get(userId);
        return { ...controls, autoToday: await deps.accountControlsRepository.countAutoToday(userId) };
    });

    /** Liga ou desliga o automático. Ligar é ato consciente: só com o corpo explícito. */
    app.put("/controls/auto", { preHandler: verifyAuth }, async (request, reply) => {
        const { autoEnabled, dailyLimit } = setAutoSchema.parse(request.body);
        const userId = userOf(request.userId);
        const current = await deps.accountControlsRepository.get(userId);
        if (autoEnabled && current.stopAll) {
            // Não liga por cima de uma parada geral: retome primeiro.
            return reply.status(409).send({ error: "stopped_resume_first" });
        }
        return deps.accountControlsRepository.setAuto(userId, { autoEnabled, dailyLimit });
    });

    /** Parada geral: desliga o automático e segura a fila. */
    app.post("/controls/stop-all", { preHandler: verifyAuth }, async (request) => {
        const { reason } = stopSchema.parse(request.body ?? {});
        return deps.accountControlsRepository.stopAll(userOf(request.userId), reason ?? null);
    });

    /** Retoma depois da parada. O automático continua desligado até alguém ligar. */
    app.post("/controls/resume", { preHandler: verifyAuth }, async (request) => {
        return deps.accountControlsRepository.resume(userOf(request.userId));
    });
}
