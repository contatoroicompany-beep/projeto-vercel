import { createHash, randomBytes } from "node:crypto";
import { jwtVerify } from "jose";
import type { JWTVerifyGetKey } from "jose";
import type { FastifyReply, FastifyRequest, preHandlerHookHandler } from "fastify";
import { AuthenticationError } from "../../core/domain/errors.js";

declare module "fastify" {
    interface FastifyRequest {
        userId?: string;
    }
}

export interface VerifyAuthOptions {
    /** Expected `iss` claim — the Supabase Auth issuer URL (`${SUPABASE_URL}/auth/v1`). */
    issuer: string;
    /** Expected `aud` claim — `"authenticated"` for a Supabase session JWT. */
    audience: string;
}

export function createVerifyAuth(getKey: JWTVerifyGetKey, options: VerifyAuthOptions): preHandlerHookHandler {
    return async (request: FastifyRequest, _reply: FastifyReply) => {
        const header = request.headers.authorization;
        if (!header?.startsWith("Bearer ")) {
            throw new AuthenticationError("missing bearer token");
        }

        const token = header.slice("Bearer ".length);
        try {
            const { payload } = await jwtVerify(token, getKey, {
                algorithms: ["ES256", "RS256"],
                issuer: options.issuer,
                audience: options.audience,
            });
            if (typeof payload.sub !== "string") {
                throw new AuthenticationError("token missing sub claim");
            }
            request.userId = payload.sub;
        } catch (err) {
            if (err instanceof AuthenticationError) {
                throw err;
            }
            throw new AuthenticationError("invalid token");
        }
    };
}

/** Prefix of the browser extension's own tokens (never a JWT, which starts with "ey"). */
export const EXTENSION_TOKEN_PREFIX = "pmx_";

export function hashExtensionToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
}

/** A new extension token: 32 random bytes, URL-safe. Shown once; only its hash is stored. */
export function newExtensionToken(): string {
    return `${EXTENSION_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

/**
 * Accepts the user's Supabase session JWT or a token of the browser extension. Only routes the
 * extension needs use this — everything else keeps accepting the session JWT alone.
 */
export function createVerifyAuthOrExtension(
    getKey: JWTVerifyGetKey,
    options: VerifyAuthOptions,
    resolveExtensionToken: (tokenHash: string) => Promise<string | null>,
): preHandlerHookHandler {
    const verifyJwt = createVerifyAuth(getKey, options);
    return async function (this: unknown, request: FastifyRequest, reply: FastifyReply) {
        const header = request.headers.authorization;
        if (header?.startsWith(`Bearer ${EXTENSION_TOKEN_PREFIX}`)) {
            const userId = await resolveExtensionToken(hashExtensionToken(header.slice("Bearer ".length)));
            if (!userId) throw new AuthenticationError("invalid extension token");
            request.userId = userId;
            return;
        }
        return (verifyJwt as (request: FastifyRequest, reply: FastifyReply) => Promise<void>)(request, reply);
    } as preHandlerHookHandler;
}

/**
 * Derives the Supabase GoTrue JWKS endpoint from a project base URL.
 * Trailing-slash safe: `new URL(path, base)` normalizes the join.
 */
export function supabaseJwksUrl(baseUrl: string): URL {
    return new URL("/auth/v1/.well-known/jwks.json", baseUrl);
}
