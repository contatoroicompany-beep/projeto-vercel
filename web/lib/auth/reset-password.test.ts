import { describe, expect, it, vi } from "vitest";
import { pepperPassword } from "./pepper-password";
import { resetPassword, validateNewPassword, type ResetPasswordClient } from "./reset-password";

type Outcome = { error: { code?: string } | null };

const PEPPER = "p".repeat(32);

function createFakeClient(outcomes: { verifyOtp?: Outcome; updateUser?: Outcome; signOut?: Outcome } = {}) {
    const calls: string[] = [];
    const verifyOtp = vi.fn<ResetPasswordClient["auth"]["verifyOtp"]>().mockImplementation(async () => {
        calls.push("verifyOtp");
        return outcomes.verifyOtp ?? { error: null };
    });
    const updateUser = vi.fn<ResetPasswordClient["auth"]["updateUser"]>().mockImplementation(async () => {
        calls.push("updateUser");
        return outcomes.updateUser ?? { error: null };
    });
    const signOut = vi.fn<ResetPasswordClient["auth"]["signOut"]>().mockImplementation(async () => {
        calls.push("signOut");
        return outcomes.signOut ?? { error: null };
    });
    return { client: { auth: { verifyOtp, updateUser, signOut } } satisfies ResetPasswordClient, verifyOtp, updateUser, signOut, calls };
}

describe("resetPassword", () => {
    it("verifies the recovery token, updates the password, then signs out everywhere, in that order", async () => {
        const { client, calls, verifyOtp, updateUser, signOut } = createFakeClient();

        await expect(resetPassword(client, "hash-123", "new-secret", PEPPER)).resolves.toEqual({ status: "updated" });

        expect(calls).toEqual(["verifyOtp", "updateUser", "signOut"]);
        expect(verifyOtp).toHaveBeenCalledWith({ type: "recovery", token_hash: "hash-123" });
        expect(updateUser).toHaveBeenCalledWith({ password: pepperPassword("new-secret", PEPPER) });
        expect(signOut).toHaveBeenCalledWith({ scope: "global" });
    });

    it("sends the peppered password, never the raw one", async () => {
        const { client, updateUser } = createFakeClient();

        await resetPassword(client, "hash-123", "new-secret", PEPPER);

        expect(JSON.stringify(updateUser.mock.calls)).not.toContain("new-secret");
    });

    it("peppers the password exactly as typed, spaces included", async () => {
        const { client, updateUser } = createFakeClient();

        await resetPassword(client, "hash-123", "  padded pass  ", PEPPER);

        expect(updateUser).toHaveBeenCalledWith({ password: pepperPassword("  padded pass  ", PEPPER) });
    });

    it("reports an invalid link and never touches the password when the token is rejected", async () => {
        const { client, updateUser, signOut } = createFakeClient({ verifyOtp: { error: { code: "otp_expired" } } });

        await expect(resetPassword(client, "hash-123", "new-secret", PEPPER)).resolves.toEqual({
            status: "invalid_link",
        });

        expect(updateUser).not.toHaveBeenCalled();
        expect(signOut).not.toHaveBeenCalled();
    });

    it("reports an invalid link without calling Supabase when the token hash is empty", async () => {
        const { client, verifyOtp } = createFakeClient();

        await expect(resetPassword(client, "", "new-secret", PEPPER)).resolves.toEqual({ status: "invalid_link" });

        expect(verifyOtp).not.toHaveBeenCalled();
    });

    it("still signs out globally when updateUser rejects, then propagates the rejection", async () => {
        const { client, updateUser, signOut } = createFakeClient();
        updateUser.mockRejectedValueOnce(new Error("network down"));

        await expect(resetPassword(client, "hash-123", "new-secret", PEPPER)).rejects.toThrow("network down");

        expect(signOut).toHaveBeenCalledWith({ scope: "global" });
    });

    it("closes the session opened by verifyOtp and asks for a new link when the update fails", async () => {
        const { client, signOut } = createFakeClient({ updateUser: { error: { code: "weak_password" } } });

        await expect(resetPassword(client, "hash-123", "abc", PEPPER)).resolves.toEqual({
            status: "error",
            message: "Senha fraca. Escolha uma senha mais forte. O link foi usado: peça um novo link de redefinição.",
        });

        expect(signOut).toHaveBeenCalledWith({ scope: "global" });
    });

    it("still reports updated when the final sign-out fails, since the password already changed", async () => {
        const { client } = createFakeClient({ signOut: { error: { code: "unexpected_failure" } } });

        await expect(resetPassword(client, "hash-123", "new-secret", PEPPER)).resolves.toEqual({ status: "updated" });
    });
});

describe("validateNewPassword", () => {
    it("accepts a non-empty password that matches its confirmation", () => {
        expect(validateNewPassword("new-secret", "new-secret")).toBeNull();
    });

    it.each([null, undefined, ""])("requires a password (got %s)", (password) => {
        expect(validateNewPassword(password, password)).toBe("A nova senha é obrigatória.");
    });

    it.each([["new-secret", "other"], ["new-secret", null], ["new-secret", undefined], ["new-secret", "new-secret "]])(
        "rejects a confirmation that differs (%s vs %s)",
        (password, confirmation) => {
            expect(validateNewPassword(password, confirmation)).toBe("As senhas não coincidem.");
        },
    );

    it("rejects a matching pair that is shorter than the minimum length", () => {
        expect(validateNewPassword("short", "short")).toBe("A senha deve ter pelo menos 8 caracteres.");
    });

    it("reports a mismatch before the length problem", () => {
        expect(validateNewPassword("short", "other")).toBe("As senhas não coincidem.");
    });
});
