import { describe, expect, it, vi } from "vitest";
import { endSession, type SessionEndingClient } from "./end-session";

function createFakeClient(result: { error: Error | null }) {
    const signOut = vi.fn<SessionEndingClient["auth"]["signOut"]>().mockResolvedValue(result);
    return { client: { auth: { signOut } } satisfies SessionEndingClient, signOut };
}

describe("endSession", () => {
    it("signs out only the current session, never every device of the user", async () => {
        const { client, signOut } = createFakeClient({ error: null });

        await endSession(client);

        expect(signOut).toHaveBeenCalledTimes(1);
        expect(signOut).toHaveBeenCalledWith({ scope: "local" });
    });

    it("resolves when Supabase confirms the sign out", async () => {
        const { client } = createFakeClient({ error: null });

        await expect(endSession(client)).resolves.toBeUndefined();
    });

    it("rethrows a Supabase failure instead of pretending the session ended", async () => {
        const failure = new Error("supabase unreachable");
        const { client } = createFakeClient({ error: failure });

        await expect(endSession(client)).rejects.toBe(failure);
    });
});
