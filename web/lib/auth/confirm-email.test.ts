import { describe, expect, it, vi } from "vitest";
import { confirmEmail, type ConfirmEmailClient } from "./confirm-email";

function createFakeClient(result: { error: { code?: string } | null }) {
    const verifyOtp = vi.fn<ConfirmEmailClient["auth"]["verifyOtp"]>().mockResolvedValue(result);
    return { client: { auth: { verifyOtp } } satisfies ConfirmEmailClient, verifyOtp };
}

describe("confirmEmail", () => {
    it("verifies the token hash as an email confirmation", async () => {
        const { client, verifyOtp } = createFakeClient({ error: null });

        await confirmEmail(client, new URLSearchParams({ token_hash: "abc123", type: "email" }));

        expect(verifyOtp).toHaveBeenCalledWith({ type: "email", token_hash: "abc123" });
    });

    it("reports confirmed when Supabase accepts the token", async () => {
        const { client } = createFakeClient({ error: null });

        await expect(
            confirmEmail(client, new URLSearchParams({ token_hash: "abc123", type: "email" })),
        ).resolves.toBe("confirmed");
    });

    it("reports invalid_link when Supabase rejects the token (expired or already used)", async () => {
        const { client } = createFakeClient({ error: { code: "otp_expired" } });

        await expect(
            confirmEmail(client, new URLSearchParams({ token_hash: "abc123", type: "email" })),
        ).resolves.toBe("invalid_link");
    });

    it.each([
        ["a type other than email", { token_hash: "abc123", type: "recovery" }],
        ["a missing type", { token_hash: "abc123" }],
        ["a missing token_hash", { type: "email" }],
        ["an empty token_hash", { token_hash: "", type: "email" }],
    ])("reports invalid_link without calling Supabase for %s", async (_label, query) => {
        const { client, verifyOtp } = createFakeClient({ error: null });

        await expect(confirmEmail(client, new URLSearchParams(query))).resolves.toBe("invalid_link");
        expect(verifyOtp).not.toHaveBeenCalled();
    });
});
