export interface SessionEndingClient {
    auth: {
        signOut(options: { scope: "local" }): Promise<{ error: Error | null }>;
    };
}

/**
 * Ends only the session of the current browser. The default Supabase scope ("global")
 * would also revoke the user's sessions on every other device.
 *
 * A failure is rethrown: when Supabase can't be reached the session cookie stays in place,
 * so redirecting to /login as if the user were signed out would only bounce back to /dashboard.
 */
export async function endSession(client: SessionEndingClient): Promise<void> {
    const { error } = await client.auth.signOut({ scope: "local" });

    if (error) {
        throw error;
    }
}
