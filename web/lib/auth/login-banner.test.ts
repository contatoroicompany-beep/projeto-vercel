import { describe, expect, it } from "vitest";
import { resolveLoginBanner } from "./login-banner";

describe("resolveLoginBanner", () => {
    it("explains an expired or reused confirmation link as an error", () => {
        expect(resolveLoginBanner("link_invalid")).toEqual({
            tone: "error",
            message:
                "O link de confirmação expirou ou já foi usado. Entre com seu e-mail e senha ou crie a conta novamente.",
        });
    });

    it("confirms a password change as a success", () => {
        expect(resolveLoginBanner("password_updated")).toEqual({
            tone: "success",
            message: "Senha alterada. Entre com a nova senha.",
        });
    });

    it.each([undefined, "", "unknown", "toString", "<script>"])("shows nothing for %s", (reason) => {
        expect(resolveLoginBanner(reason)).toBeNull();
    });
});
