import type { Session, User } from "@supabase/supabase-js";

/**
 * Local-only escape hatch: with DEV_SKIP_AUTH=true in .env.local, the app behaves as if a
 * user is signed in, so the painel can be browsed without a working Supabase project.
 * Never active outside `next dev` — NODE_ENV is "production" in any build.
 */
export function isDevAuthBypass(): boolean {
    return process.env.NODE_ENV === "development" && process.env.DEV_SKIP_AUTH === "true";
}

export const DEV_USER = {
    id: "00000000-0000-0000-0000-000000000000",
    email: "dev@localhost",
    aud: "authenticated",
    role: "authenticated",
    app_metadata: {},
    user_metadata: {},
    created_at: new Date(0).toISOString(),
} as User;

export const DEV_SESSION = {
    access_token: "dev-skip-auth",
    refresh_token: "dev-skip-auth",
    token_type: "bearer",
    expires_in: 3600,
    user: DEV_USER,
} as Session;
