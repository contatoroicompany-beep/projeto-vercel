import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authErrorMessage } from "./auth-error-message";

describe("authErrorMessage", () => {
    const consoleError = vi.spyOn(console, "error");

    beforeEach(() => {
        consoleError.mockImplementation(() => undefined);
    });

    afterEach(() => {
        consoleError.mockReset();
    });

    it.each([
        ["invalid_credentials", "E-mail ou senha incorretos."],
        ["email_not_confirmed", "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada."],
        ["weak_password", "Senha fraca. Escolha uma senha mais forte."],
        ["email_address_invalid", "E-mail inválido."],
        ["over_email_send_rate_limit", "Muitos e-mails enviados. Aguarde alguns minutos antes de tentar de novo."],
        ["over_request_rate_limit", "Muitas tentativas. Aguarde alguns minutos."],
    ])("maps %s to a fixed Portuguese message", (code, expected) => {
        expect(authErrorMessage({ code })).toBe(expected);
    });

    it("falls back to a generic message for an unknown code", () => {
        expect(authErrorMessage({ code: "something_new" })).toBe(
            "Não foi possível concluir a operação. Tente novamente.",
        );
    });

    it("falls back to a generic message when there is no code", () => {
        expect(authErrorMessage({})).toBe("Não foi possível concluir a operação. Tente novamente.");
    });

    it("does not treat inherited object keys as known codes", () => {
        expect(authErrorMessage({ code: "toString" })).toBe(
            "Não foi possível concluir a operação. Tente novamente.",
        );
    });

    describe("diagnostic log", () => {
        it("logs code, status and message of an error it cannot map", () => {
            authErrorMessage({ code: "unexpected_failure", status: 500, message: "Error sending recovery email" });

            expect(consoleError).toHaveBeenCalledWith("[auth] unmapped error", {
                code: "unexpected_failure",
                status: 500,
                message: "Error sending recovery email",
            });
        });

        it("logs an error that has no code, such as a gateway 429", () => {
            authErrorMessage({ status: 429, message: "Too Many Requests" });

            expect(consoleError).toHaveBeenCalledWith("[auth] unmapped error", {
                code: undefined,
                status: 429,
                message: "Too Many Requests",
            });
        });

        it("stays silent for a code that has its own message", () => {
            authErrorMessage({ code: "over_email_send_rate_limit", status: 429, message: "rate limit" });

            expect(consoleError).not.toHaveBeenCalled();
        });
    });
});
