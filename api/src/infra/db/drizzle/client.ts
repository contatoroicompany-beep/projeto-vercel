import { drizzle } from "drizzle-orm/node-postgres";
import type { PoolConfig } from "pg";
import { Pool } from "pg";
import { env } from "../../../config/env.js";
import { SUPABASE_CA_CERTIFICATE } from "../certs/supabase-ca.js";

export interface DbClientOptions {
    /**
     * Full TLS verification against Supabase's CA (default: `env.DATABASE_SSL`).
     * `false` for the local, cert-less test Postgres; `true` for hosted Supabase.
     */
    ssl?: boolean;
}

/**
 * `pg-connection-string` parses a `sslmode` query param out of `DATABASE_URL` and that
 * parsed value wins over the `ssl` object passed to `new Pool(...)`, silently overriding
 * (or stripping entirely) the bundled Supabase CA config below. Reject it outright instead
 * of letting it degrade TLS verification without anyone noticing.
 */
const SSL_MODE_QUERY_PARAM_PATTERN = /[?&]sslmode=/i;

export function createDbClient(
    connectionString: string = env.DATABASE_URL,
    options: DbClientOptions = { ssl: env.DATABASE_SSL },
) {
    const poolConfig: PoolConfig = {
        connectionString,
        max: env.DATABASE_POOL_MAX,
        // Release idle connections quickly so paused serverless instances don't sit on the
        // pooler's small client budget.
        idleTimeoutMillis: 10_000,
    };
    if (options.ssl) {
        if (SSL_MODE_QUERY_PARAM_PATTERN.test(connectionString)) {
            throw new Error(
                "DATABASE_URL must not set an sslmode query param: pg-connection-string parses it " +
                    "and it silently overrides the bundled Supabase CA config in this file (e.g. " +
                    "sslmode=require drops the CA, sslmode=no-verify disables verification, " +
                    "sslmode=disable turns off TLS entirely). Remove sslmode from DATABASE_URL.",
            );
        }
        poolConfig.ssl = { ca: SUPABASE_CA_CERTIFICATE, rejectUnauthorized: true };
    }
    const pool = new Pool(poolConfig);
    return { db: drizzle(pool), pool };
}
