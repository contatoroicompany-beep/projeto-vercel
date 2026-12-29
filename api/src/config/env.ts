import "dotenv/config";
import { z } from "zod";

/**
 * Exact `"true"`/`"false"` only (or absent, defaulting to `"false"`) — anything else,
 * including an empty string or a differently-cased/whitespace value, fails loudly at
 * boot instead of silently disabling TLS verification against the hosted DB.
 */
export const databaseSslSchema = z
    .enum(["true", "false"])
    .default("false")
    .transform((val) => val === "true");

/**
 * Base64-encoded 32-byte AES-256 key. Decoded eagerly so a wrong-length or
 * malformed key fails loudly at boot instead of at the first encrypt/decrypt
 * call. Generate with: openssl rand -base64 32
 */
export const tokenEncryptionKeySchema = z.string().transform((val, ctx) => {
    const trimmed = val.trim();
    if (!/^[A-Za-z0-9+/]{43}=$/.test(trimmed)) {
        ctx.addIssue({
            code: "custom",
            message: "TOKEN_ENCRYPTION_KEY must be a base64-encoded 32-byte key (generate with: openssl rand -base64 32)",
        });
        return z.NEVER;
    }
    return Buffer.from(trimmed, "base64");
});

const envSchema = z.object({
    DATABASE_URL: z.url(),
    DATABASE_SSL: databaseSslSchema,
    /**
     * Max connections per process. Supabase's session pooler caps a project at 15 clients in
     * total, and on serverless every warm instance holds its own pool — keep this small there
     * (e.g. 3). Unset = pg's default (10), fine for one local process.
     */
    DATABASE_POOL_MAX: z.coerce.number().int().positive().optional(),
    TOKEN_ENCRYPTION_KEY: tokenEncryptionKeySchema,
    ML_API_BASE_URL: z.url().default("https://api.mercadolibre.com"),
    ML_REDIRECT_URI: z.url(),
    SUPABASE_URL: z.url(),
    WEB_APP_URL: z.url(),
    OAUTH_STATE_SECRET: z.string(),
    /** Shared secret Vercel Cron sends as "Authorization: Bearer …"; the cron route is off without it. */
    CRON_SECRET: z.string().min(16).optional(),
    PORT: z.coerce.number().int().positive().default(3000),
});

export const env = envSchema.parse(process.env);
