import type { IncomingMessage, ServerResponse } from "node:http";
import type { FastifyInstance } from "fastify";
import { buildServer, createApiConfig, createApiDeps } from "./server.js";

let appPromise: Promise<FastifyInstance> | null = null;

/** Built once per function instance and reused across invocations (DB pool, JWKS cache). */
function getApp(): Promise<FastifyInstance> {
    appPromise ??= (async () => {
        const app = buildServer(createApiDeps(), createApiConfig());
        await app.ready();
        return app;
    })();
    return appPromise;
}

/** Vercel Node function entry: hands the raw request to Fastify's server. */
export default async function handler(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const app = await getApp();
    app.server.emit("request", request, response);
}
