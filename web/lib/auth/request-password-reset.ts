import { authErrorMessage, type AuthErrorLike } from "./auth-error-message";

export interface RequestPasswordResetClient {
    auth: {
        resetPasswordForEmail(email: string): Promise<{ error: AuthErrorLike | null }>;
    };
}

export type RequestPasswordResetResult = { status: "sent" } | { status: "error"; message: string };

/**
 * Supabase answers the same way whether or not the email has an account, so success is
 * always `sent` and the UI never reveals which emails are registered. The link target lives
 * in the "Reset password" email template (`/reset-password?token_hash=...`), not here.
 */
export async function requestPasswordReset(
    client: RequestPasswordResetClient,
    email: string,
): Promise<RequestPasswordResetResult> {
    const { error } = await client.auth.resetPasswordForEmail(email);

    return error ? { status: "error", message: authErrorMessage(error) } : { status: "sent" };
}
