import type { MlCredential } from "@/lib/api-client";

export interface ConnectionBanner {
    tone: "success" | "error";
    message: string;
}

const ERROR_MESSAGES = {
    access_denied: "Autorização cancelada. Nenhuma conta foi conectada.",
    invalid_state: "O link de autorização expirou ou é inválido. Tente conectar novamente.",
    exchange_failed: "O Mercado Livre recusou a autorização. Tente conectar novamente.",
    server_error: "Ocorreu um erro ao conectar a conta. Tente novamente em instantes.",
} as const;

type ErrorReason = keyof typeof ERROR_MESSAGES;

function isErrorReason(value: string | undefined): value is ErrorReason {
    return value !== undefined && Object.hasOwn(ERROR_MESSAGES, value);
}

/**
 * Maps the callback's `?status=`/`?reason=` to a banner. Purely informational — the connection
 * state itself always comes from GET /ml-account/status. Unknown values yield no banner, so
 * nothing from the query string is ever rendered.
 */
export function resolveConnectionBanner(
    status: string | undefined,
    reason: string | undefined,
): ConnectionBanner | null {
    if (status === "connected") {
        return { tone: "success", message: "Conta Mercado Livre conectada com sucesso." };
    }
    if (status === "disconnected") {
        return { tone: "success", message: "Conta desconectada." };
    }
    if (status === "error" && isErrorReason(reason)) {
        return { tone: "error", message: ERROR_MESSAGES[reason] };
    }
    return null;
}

const CREDENTIAL_ERROR_MESSAGES = {
    in_use: "Não é possível alterar essa credencial: ela está em uso pela conexão ativa. Desconecte a conta antes de editar ou excluir.",
    not_found: "Credencial não encontrada.",
} as const;

type CredentialErrorReason = keyof typeof CREDENTIAL_ERROR_MESSAGES;

function isCredentialErrorReason(value: string | undefined): value is CredentialErrorReason {
    return value !== undefined && Object.hasOwn(CREDENTIAL_ERROR_MESSAGES, value);
}

/**
 * Maps the credential actions' `?credentialUpdated=`/`?credentialError=` to a notice. Errors win
 * over the success flag; unknown values yield nothing, so query-string text is never rendered.
 */
export function resolveCredentialNotice(
    credentialUpdated: string | undefined,
    credentialError: string | undefined,
): ConnectionBanner | null {
    if (isCredentialErrorReason(credentialError)) {
        return { tone: "error", message: CREDENTIAL_ERROR_MESSAGES[credentialError] };
    }
    if (credentialUpdated === "1") {
        return { tone: "success", message: "Credencial atualizada." };
    }
    return null;
}

/**
 * The credential the `?edit=<id>` form is for: only a listed credential that no connected
 * account uses. Anything else (unknown id, one in use, no param) yields null.
 */
export function resolveEditingCredential(
    credentials: MlCredential[],
    editParam: string | undefined,
    credentialsInUse: string | null | ReadonlySet<string>,
): MlCredential | null {
    const inUse = typeof credentialsInUse === "string" ? editParam === credentialsInUse : (credentialsInUse?.has(editParam ?? "") ?? false);
    if (editParam === undefined || inUse) {
        return null;
    }
    return credentials.find((credential) => credential.id === editParam) ?? null;
}
