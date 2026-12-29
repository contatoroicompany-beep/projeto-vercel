export interface AuthErrorLike {
    code?: string;
    status?: number;
    message?: string;
}

const MESSAGES_BY_CODE = {
    invalid_credentials: "E-mail ou senha incorretos.",
    email_not_confirmed: "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
    weak_password: "Senha fraca. Escolha uma senha mais forte.",
    email_address_invalid: "E-mail inválido.",
    over_email_send_rate_limit: "Muitos e-mails enviados. Aguarde alguns minutos antes de tentar de novo.",
    over_request_rate_limit: "Muitas tentativas. Aguarde alguns minutos.",
} as const;

const GENERIC_MESSAGE = "Não foi possível concluir a operação. Tente novamente.";

type KnownCode = keyof typeof MESSAGES_BY_CODE;

function isKnownCode(code: string | undefined): code is KnownCode {
    return code !== undefined && Object.hasOwn(MESSAGES_BY_CODE, code);
}

/**
 * Maps a Supabase Auth error to a fixed Portuguese message. The error's own `message` is
 * never shown: it is English, and its wording is not part of Supabase's contract.
 *
 * Every unmapped error collapses into the same generic message, which hides its cause (a
 * failing SMTP provider, a gateway 429 without a code, ...). Those are logged server-side —
 * never to the user — so the real code, status and message stay visible.
 */
export function authErrorMessage(error: AuthErrorLike): string {
    if (isKnownCode(error.code)) {
        return MESSAGES_BY_CODE[error.code];
    }

    console.error("[auth] unmapped error", { code: error.code, status: error.status, message: error.message });
    return GENERIC_MESSAGE;
}
