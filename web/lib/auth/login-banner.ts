export type LoginBanner = { tone: "error" | "success"; message: string };

const BANNERS_BY_REASON = {
    link_invalid: {
        tone: "error",
        message:
            "O link de confirmação expirou ou já foi usado. Entre com seu e-mail e senha ou crie a conta novamente.",
    },
    password_updated: {
        tone: "success",
        message: "Senha alterada. Entre com a nova senha.",
    },
} as const satisfies Record<string, LoginBanner>;

type LoginBannerReason = keyof typeof BANNERS_BY_REASON;

function isLoginBannerReason(value: string | undefined): value is LoginBannerReason {
    return value !== undefined && Object.hasOwn(BANNERS_BY_REASON, value);
}

/** Unknown values yield no banner, so nothing from the query string is ever rendered. */
export function resolveLoginBanner(reason: string | undefined): LoginBanner | null {
    return isLoginBannerReason(reason) ? BANNERS_BY_REASON[reason] : null;
}
