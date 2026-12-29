import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthErrorLike } from "./auth-error-message";
import { pepperPassword, type PasswordPeppers } from "./pepper-password";
import { signInWithEmail, type SignInClient } from "./sign-in";

type Outcome = { error: AuthErrorLike | null };

const CURRENT = "c".repeat(32);
const OLD_ONE = "1".repeat(32);
const OLD_TWO = "2".repeat(32);

const invalidCredentials: Outcome = { error: { code: "invalid_credentials" } };
const success: Outcome = { error: null };

const singlePepper: PasswordPeppers = { current: CURRENT, previous: [] };
const rotatingPeppers: PasswordPeppers = { current: CURRENT, previous: [OLD_ONE, OLD_TWO] };

function createFakeClient(signInOutcomes: Outcome[], updateUserOutcome: Outcome = success) {
    const remaining = [...signInOutcomes];
    const signInWithPassword = vi
        .fn<SignInClient["auth"]["signInWithPassword"]>()
        .mockImplementation(async () => remaining.shift() ?? invalidCredentials);
    const updateUser = vi.fn<SignInClient["auth"]["updateUser"]>().mockResolvedValue(updateUserOutcome);
    return { client: { auth: { signInWithPassword, updateUser } } satisfies SignInClient, signInWithPassword, updateUser };
}

function sentPasswords(signInWithPassword: ReturnType<typeof createFakeClient>["signInWithPassword"]): string[] {
    return signInWithPassword.mock.calls.map(([credentials]) => credentials.password);
}

function silenceConsole() {
    return {
        info: vi.spyOn(console, "info").mockImplementation(() => undefined),
        error: vi.spyOn(console, "error").mockImplementation(() => undefined),
    };
}

describe("signInWithEmail", () => {
    let consoleSpies: ReturnType<typeof silenceConsole>;

    beforeEach(() => {
        consoleSpies = silenceConsole();
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it("signs in with the current pepper in a single call and does not re-hash", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([success]);

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "signed_in",
        });

        expect(sentPasswords(signInWithPassword)).toEqual([pepperPassword("secret123", CURRENT)]);
        expect(signInWithPassword).toHaveBeenCalledWith({
            email: "seller@example.com",
            password: pepperPassword("secret123", CURRENT),
        });
        expect(updateUser).not.toHaveBeenCalled();
    });

    it("never sends the raw password", async () => {
        const { client, signInWithPassword } = createFakeClient([invalidCredentials, invalidCredentials, success]);

        await signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers);

        expect(JSON.stringify(signInWithPassword.mock.calls)).not.toContain("secret123");
    });

    it("makes no extra attempt when there are no previous peppers, and reports the mapped error", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([invalidCredentials]);

        await expect(signInWithEmail(client, "seller@example.com", "secret123", singlePepper)).resolves.toEqual({
            status: "error",
            message: "E-mail ou senha incorretos.",
        });

        expect(signInWithPassword).toHaveBeenCalledTimes(1);
        expect(updateUser).not.toHaveBeenCalled();
    });

    it("tries the previous peppers in order, stops at the first match, and re-hashes with the current pepper", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([invalidCredentials, success]);

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "signed_in",
        });

        expect(sentPasswords(signInWithPassword)).toEqual([
            pepperPassword("secret123", CURRENT),
            pepperPassword("secret123", OLD_ONE),
        ]);
        expect(updateUser).toHaveBeenCalledTimes(1);
        expect(updateUser).toHaveBeenCalledWith({ password: pepperPassword("secret123", CURRENT) });
        expect(consoleSpies.info).toHaveBeenCalledWith("[auth] password rehashed to current pepper");
    });

    it("reaches the last previous pepper when the earlier ones do not match", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([
            invalidCredentials,
            invalidCredentials,
            success,
        ]);

        await signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers);

        expect(sentPasswords(signInWithPassword)).toEqual([
            pepperPassword("secret123", CURRENT),
            pepperPassword("secret123", OLD_ONE),
            pepperPassword("secret123", OLD_TWO),
        ]);
        expect(updateUser).toHaveBeenCalledWith({ password: pepperPassword("secret123", CURRENT) });
    });

    it("keeps the login valid and logs when the re-hash returns an error", async () => {
        const { client } = createFakeClient([invalidCredentials, success], { error: { code: "unexpected_failure", status: 500 } });

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "signed_in",
        });

        expect(consoleSpies.error).toHaveBeenCalledWith("[auth] password rehash failed", {
            code: "unexpected_failure",
            status: 500,
        });
    });

    it("keeps the login valid and logs when the re-hash throws", async () => {
        const { client, updateUser } = createFakeClient([invalidCredentials, success]);
        updateUser.mockRejectedValueOnce(new Error("network down"));

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "signed_in",
        });

        expect(consoleSpies.error).toHaveBeenCalledWith("[auth] password rehash failed", expect.anything());
    });

    it("does not retry with previous peppers when the current attempt fails for another reason", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([
            { error: { code: "over_request_rate_limit" } },
        ]);

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "error",
            message: "Muitas tentativas. Aguarde alguns minutos.",
        });

        expect(signInWithPassword).toHaveBeenCalledTimes(1);
        expect(updateUser).not.toHaveBeenCalled();
    });

    it("returns email_not_confirmed from a previous-pepper attempt without re-hashing", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([
            invalidCredentials,
            { error: { code: "email_not_confirmed" } },
        ]);

        await expect(signInWithEmail(client, "seller@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "error",
            message: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
        });

        expect(signInWithPassword).toHaveBeenCalledTimes(2);
        expect(updateUser).not.toHaveBeenCalled();
    });

    it("attempts every pepper and reports invalid credentials when none matches", async () => {
        const { client, signInWithPassword, updateUser } = createFakeClient([
            invalidCredentials,
            invalidCredentials,
            invalidCredentials,
        ]);

        await expect(signInWithEmail(client, "unknown@example.com", "secret123", rotatingPeppers)).resolves.toEqual({
            status: "error",
            message: "E-mail ou senha incorretos.",
        });

        expect(signInWithPassword).toHaveBeenCalledTimes(3);
        expect(updateUser).not.toHaveBeenCalled();
    });
});
