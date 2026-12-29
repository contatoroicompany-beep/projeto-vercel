import { describe, expect, it, vi } from "vitest";
import { pepperPassword } from "./pepper-password";
import { signUpWithEmail, type SignUpClient } from "./sign-up";

type SignUpResponse = Awaited<ReturnType<SignUpClient["auth"]["signUp"]>>;

const PEPPER = "p".repeat(32);

function createFakeClient(response: SignUpResponse) {
    const signUp = vi.fn<SignUpClient["auth"]["signUp"]>().mockResolvedValue(response);
    return { client: { auth: { signUp } } satisfies SignUpClient, signUp };
}

describe("signUpWithEmail", () => {
    it("sends the peppered password to Supabase, never the raw one", async () => {
        const { client, signUp } = createFakeClient({ data: { session: null }, error: null });

        await signUpWithEmail(client, "seller@example.com", "secret123", PEPPER);

        expect(signUp).toHaveBeenCalledWith({
            email: "seller@example.com",
            password: pepperPassword("secret123", PEPPER),
        });
        expect(JSON.stringify(signUp.mock.calls)).not.toContain("secret123");
    });

    it("rejects a too-short password locally, without calling Supabase", async () => {
        const { client, signUp } = createFakeClient({ data: { session: null }, error: null });

        await expect(signUpWithEmail(client, "seller@example.com", "1234567", PEPPER)).resolves.toEqual({
            status: "error",
            message: "A senha deve ter pelo menos 8 caracteres.",
        });

        expect(signUp).not.toHaveBeenCalled();
    });

    it("reports signed_in when Supabase returns a session (confirmation disabled)", async () => {
        const { client } = createFakeClient({ data: { session: { access_token: "t" } }, error: null });

        await expect(signUpWithEmail(client, "seller@example.com", "secret123", PEPPER)).resolves.toEqual({
            status: "signed_in",
        });
    });

    it("reports confirmation_pending with the email when there is no session", async () => {
        const { client } = createFakeClient({ data: { session: null }, error: null });

        await expect(signUpWithEmail(client, "seller@example.com", "secret123", PEPPER)).resolves.toEqual({
            status: "confirmation_pending",
            email: "seller@example.com",
        });
    });

    it("reports a mapped Portuguese message on error, never Supabase's own text", async () => {
        const { client } = createFakeClient({
            data: { session: null },
            error: { code: "weak_password" },
        });

        await expect(signUpWithEmail(client, "seller@example.com", "password12", PEPPER)).resolves.toEqual({
            status: "error",
            message: "Senha fraca. Escolha uma senha mais forte.",
        });
    });
});
