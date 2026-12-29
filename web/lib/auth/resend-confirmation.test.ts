import { describe, expect, it, vi } from "vitest";
import { resendConfirmation, type ResendClient } from "./resend-confirmation";

function createFakeClient(result: { error: { code?: string } | null }) {
    const resend = vi.fn<ResendClient["auth"]["resend"]>().mockResolvedValue(result);
    return { client: { auth: { resend } } satisfies ResendClient, resend };
}

describe("resendConfirmation", () => {
    it("asks Supabase to resend the signup confirmation for that email", async () => {
        const { client, resend } = createFakeClient({ error: null });

        await resendConfirmation(client, "seller@example.com");

        expect(resend).toHaveBeenCalledWith({ type: "signup", email: "seller@example.com" });
    });

    it("reports sent when Supabase accepts", async () => {
        const { client } = createFakeClient({ error: null });

        await expect(resendConfirmation(client, "seller@example.com")).resolves.toEqual({ status: "sent" });
    });

    it("reports the rate-limit message when Supabase throttles the resend", async () => {
        const { client } = createFakeClient({ error: { code: "over_email_send_rate_limit" } });

        await expect(resendConfirmation(client, "seller@example.com")).resolves.toEqual({
            status: "error",
            message: "Muitos e-mails enviados. Aguarde alguns minutos antes de tentar de novo.",
        });
    });
});
