export type RouteAccess = "public_only" | "always" | "protected";

const PUBLIC_ONLY_PREFIXES = ["/login", "/signup", "/forgot-password"] as const;
const ALWAYS_PREFIXES = ["/auth/confirm", "/reset-password"] as const;

function matchesPrefix(pathname: string, prefix: string): boolean {
    return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

/**
 * - public_only: signed-out users only (signed-in users are sent to /dashboard).
 * - always: reachable with or without a session — the email confirmation link must work
 *   even if another account is signed in, since verifyOtp replaces that session. The same
 *   goes for /reset-password: its link carries the recovery token, and the password change
 *   signs out every session anyway.
 * - protected: signed-in users only.
 */
export function routeAccessFor(pathname: string): RouteAccess {
    if (ALWAYS_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))) {
        return "always";
    }
    if (PUBLIC_ONLY_PREFIXES.some((prefix) => matchesPrefix(pathname, prefix))) {
        return "public_only";
    }
    return "protected";
}
