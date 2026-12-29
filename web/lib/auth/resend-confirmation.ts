import { authErrorMessage, type AuthErrorLike } from "./auth-error-message";

export interface ResendClient {
    auth: {
        resend(params: { type: "signup"; email: string }): Promise<{ error: AuthErrorLike | null }>;
    };
}

export type ResendResult = { status: "sent" } | { status: "error"; message: string };

export async function resendConfirmation(client: ResendClient, email: string): Promise<ResendResult> {
    const { error } = await client.auth.resend({ type: "signup", email });

    return error ? { status: "error", message: authErrorMessage(error) } : { status: "sent" };
}
