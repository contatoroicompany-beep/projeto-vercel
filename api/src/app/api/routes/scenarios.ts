import { z } from "zod";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyInstance } from "fastify";
import type { ScenarioRepository } from "../../../core/ports/scenario-repository.js";
import { AuthenticationError } from "../../../core/domain/errors.js";
import { createVerifyAuth } from "../auth.js";

const MAX_MLBS_PER_SCENARIO = 1000;

// MLB ids are normalized to upper case without separators ("mlb-123" → "MLB123"), the
// shape the ML API returns and the sweep queue stores.
const mlbSchema = z
    .string()
    .transform((value) => value.trim().toUpperCase().replace(/[^A-Z0-9]/g, ""))
    .pipe(z.string().regex(/^MLB\d+$/, "invalid MLB id"));

const scenarioBodySchema = z.object({
    name: z.string().trim().min(1).max(120),
    active: z.boolean(),
    mlbFilter: z
        .array(mlbSchema)
        .max(MAX_MLBS_PER_SCENARIO)
        .transform((mlbs) => [...new Set(mlbs)]),
});

const createScenarioSchema = scenarioBodySchema.extend({ active: z.boolean().default(true) });

const updateScenarioSchema = scenarioBodySchema
    .partial()
    .refine((input) => Object.keys(input).length > 0, "empty update");

// Scenario ids are uuids; anything else can only be "not found" (and would make Postgres throw).
function isScenarioId(value: string): boolean {
    return z.uuid().safeParse(value).success;
}

export function registerScenarioRoutes(
    app: FastifyInstance,
    deps: { scenarioRepository: ScenarioRepository },
    config: { getKey: JWTVerifyGetKey; issuer: string; audience: string },
): void {
    const verifyAuth = createVerifyAuth(config.getKey, { issuer: config.issuer, audience: config.audience });

    app.get<{ Querystring: { all?: string } }>("/scenarios", { preHandler: verifyAuth }, async (request) => {
        if (!request.userId) {
            throw new AuthenticationError("missing user");
        }
        // Default stays "active only" — the dashboard and older clients rely on it.
        if (request.query.all === "true") {
            return deps.scenarioRepository.listScenarios(request.userId);
        }
        return deps.scenarioRepository.listActiveScenarios(request.userId);
    });

    app.get<{ Params: { id: string } }>("/scenarios/:id", { preHandler: verifyAuth }, async (request, reply) => {
        const scenario = isScenarioId(request.params.id)
            ? await deps.scenarioRepository.getScenario(request.userId!, request.params.id)
            : null;
        if (!scenario) {
            return reply.status(404).send({ error: "scenario_not_found" });
        }
        return scenario;
    });

    app.post("/scenarios", { preHandler: verifyAuth }, async (request, reply) => {
        const input = createScenarioSchema.parse(request.body ?? {});
        const scenario = await deps.scenarioRepository.createScenario(request.userId!, input);
        return reply.status(201).send(scenario);
    });

    app.patch<{ Params: { id: string } }>("/scenarios/:id", { preHandler: verifyAuth }, async (request, reply) => {
        const input = updateScenarioSchema.parse(request.body ?? {});
        const scenario = isScenarioId(request.params.id)
            ? await deps.scenarioRepository.updateScenario(request.userId!, request.params.id, input)
            : null;
        if (!scenario) {
            return reply.status(404).send({ error: "scenario_not_found" });
        }
        return scenario;
    });

    app.delete<{ Params: { id: string } }>("/scenarios/:id", { preHandler: verifyAuth }, async (request, reply) => {
        const deleted =
            isScenarioId(request.params.id) &&
            (await deps.scenarioRepository.deleteScenario(request.userId!, request.params.id));
        if (!deleted) {
            return reply.status(404).send({ error: "scenario_not_found" });
        }
        return reply.status(204).send();
    });
}
