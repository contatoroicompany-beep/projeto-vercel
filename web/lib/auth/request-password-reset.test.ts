import { describe, expect, it, vi } from "vitest";
import { requestPasswordReset, type RequestPasswordResetClient } from "./request-password-reset";

function createFakeClient(result: { error: { code?: string } | null }) {
    const resetPasswordForEmail = vi
        .fn<RequestPasswordResetClient["auth"]["resetPasswordForEmail"]>()
        .mockResolvedValue(result);
    return { client: { auth: { resetPasswordForEmail } } satisfies RequestPasswordResetClient, resetPasswordForEmail };
}

describe("requestPasswordReset", () => {
    it("asks Supabase to send the recovery email to that address", async () => {
        const { client, resetPasswordForEmail } = createFakeClient({ error: null });

        await requestPasswordReset(client, "seller@example.com");

        expect(resetPasswordForEmail).toHaveBeenCalledWith("seller@example.com");
    });

    it("reports sent when Supabase accepts", async () => {
        const { client } = createFakeClient({ error: null });

        await expect(requestPasswordReset(client, "seller@example.com")).resolves.toEqual({ status: "sent" });
    });

    it("reports the rate-limit message when Supabase throttles the email", async () => {
        const { client } = createFakeClient({ error: { code: "over_email_send_rate_limit" } });

        await expect(requestPasswordReset(client, "seller@example.com")).resolves.toEqual({
            status: "error",
            message: "Muitos e-mails enviados. Aguarde alguns minutos antes de tentar de novo.",
        });
    });

    it("falls back to the generic message for an unknown error code", async () => {
        const { client } = createFakeClient({ error: { code: "something_new" } });

        await expect(requestPasswordReset(client, "seller@example.com")).resolves.toEqual({
            status: "error",
            message: "Não foi possível concluir a operação. Tente novamente.",
        });
    });
});
