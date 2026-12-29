import type { AuthErrorLike } from "./auth-error-message";

export interface ConfirmEmailClient {
    auth: {
        verifyOtp(params: { type: "email"; token_hash: string }): Promise<{ error: AuthErrorLike | null }>;
    };
}

export type ConfirmEmailOutcome = "confirmed" | "invalid_link";

/**
 * Handles the link from the "Confirm signup" email template
 * (`/auth/confirm?token_hash=...&type=email`).
 * Only `type=email` is accepted — a `recovery` link must never open a session here.
 * Password recovery does not go through this route at all (ADR-0016).
 */
export async function confirmEmail(
    client: ConfirmEmailClient,
    params: URLSearchParams,
): Promise<ConfirmEmailOutcome> {
    const tokenHash = params.get("token_hash");
    const type = params.get("type");

    if (type !== "email" || !tokenHash) {
        return "invalid_link";
    }

    const { error } = await client.auth.verifyOtp({ type: "email", token_hash: tokenHash });

    return error ? "invalid_link" : "confirmed";
}
