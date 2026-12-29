import { createHmac } from "node:crypto";

const MINIMUM_PEPPER_LENGTH = 32;

export interface PasswordPeppers {
    /** Used for signup, password reset and as the first login attempt. */
    readonly current: string;
    /** Older peppers, accepted for login only; a match triggers a transparent re-hash. */
    readonly previous: readonly string[];
}

/**
 * Supabase Auth (GoTrue) bcrypts whatever string it receives, so the pepper is applied
 * before the password leaves our server: HMAC-SHA256 keyed by the pepper, base64-encoded
 * (always 44 chars, safely under bcrypt's 72-byte input limit regardless of password length).
 */
export function pepperPassword(password: string, pepper: string): string {
    return createHmac("sha256", pepper).update(password).digest("base64");
}

/**
 * Reads `AUTH_PASSWORD_PEPPERS`: comma-separated, the first entry is the current pepper.
 * Base64 never contains a comma, so the separator is unambiguous. Throws on anything
 * invalid so a misconfigured deploy fails instead of hashing with a weak or missing pepper.
 */
export function readPasswordPeppers(environment: Record<string, string | undefined>): PasswordPeppers {
    const rawValue = environment.AUTH_PASSWORD_PEPPERS;
    if (rawValue === undefined || rawValue.trim() === "") {
        throw new Error("AUTH_PASSWORD_PEPPERS must be set (comma-separated, the first entry is the current pepper).");
    }

    const entries = rawValue.split(",").map((entry) => entry.trim());
    if (entries.some((entry) => entry.length < MINIMUM_PEPPER_LENGTH)) {
        throw new Error(
            `Every AUTH_PASSWORD_PEPPERS entry must have at least ${MINIMUM_PEPPER_LENGTH} characters (empty entries are not allowed).`,
        );
    }

    const [current, ...previous] = entries;
    if (current === undefined) {
        throw new Error("AUTH_PASSWORD_PEPPERS must contain at least one pepper.");
    }
    return { current, previous };
}
