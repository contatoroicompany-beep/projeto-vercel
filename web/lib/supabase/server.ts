import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { DEV_SESSION, DEV_USER, isDevAuthBypass } from "./dev-auth-bypass";

export async function createClient() {
    const cookieStore = await cookies();

    const client = createServerClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
            cookies: {
                getAll() {
                    return cookieStore.getAll();
                },
                setAll(cookiesToSet) {
                    try {
                        cookiesToSet.forEach(({ name, value, options }) =>
                            cookieStore.set(name, value, options),
                        );
                    } catch {
                        // Called from a Server Component render, where cookies can't be
                        // written. middleware.ts refreshes the session on every request instead.
                    }
                },
            },
        },
    );

    if (isDevAuthBypass()) {
        // Every page and action reads the session through this client, so faking it here
        // is enough to skip login everywhere (see dev-auth-bypass.ts).
        client.auth.getSession = (async () => ({ data: { session: DEV_SESSION }, error: null })) as typeof client.auth.getSession;
        client.auth.getUser = (async () => ({ data: { user: DEV_USER }, error: null })) as typeof client.auth.getUser;
    }

    return client;
}
