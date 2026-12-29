import { describe, expect, it } from "vitest";
import { resolveConnectionBanner, resolveCredentialNotice, resolveEditingCredential } from "./banner";

describe("resolveConnectionBanner", () => {
    it("confirms a successful connection", () => {
        expect(resolveConnectionBanner("connected", undefined)).toEqual({
            tone: "success",
            message: "Conta Mercado Livre conectada com sucesso.",
        });
    });

    it("confirms a disconnection", () => {
        expect(resolveConnectionBanner("disconnected", undefined)).toEqual({
            tone: "success",
            message: "Conta desconectada.",
        });
    });

    it("maps a known error reason", () => {
        expect(resolveConnectionBanner("error", "access_denied")?.tone).toBe("error");
    });

    it.each([undefined, "", "unknown", "<script>"])("shows nothing for status %s", (status) => {
        expect(resolveConnectionBanner(status, undefined)).toBeNull();
    });
});

describe("resolveCredentialNotice", () => {
    it("confirms an update", () => {
        expect(resolveCredentialNotice("1", undefined)).toEqual({
            tone: "success",
            message: "Credencial atualizada.",
        });
    });

    it("explains that an in-use credential must be disconnected first", () => {
        const notice = resolveCredentialNotice(undefined, "in_use");

        expect(notice?.tone).toBe("error");
        expect(notice?.message).toContain("Desconecte a conta");
    });

    it("reports a credential that was not found", () => {
        expect(resolveCredentialNotice(undefined, "not_found")).toEqual({
            tone: "error",
            message: "Credencial não encontrada.",
        });
    });

    it("prefers the error when both params are present", () => {
        expect(resolveCredentialNotice("1", "not_found")?.tone).toBe("error");
    });

    it.each([undefined, "", "0", "true", "<script>"])("shows nothing for credentialUpdated %s", (updated) => {
        expect(resolveCredentialNotice(updated, undefined)).toBeNull();
    });

    it.each(["", "unknown", "<script>"])("shows nothing for credentialError %s", (error) => {
        expect(resolveCredentialNotice(undefined, error)).toBeNull();
    });
});

describe("resolveEditingCredential", () => {
    const credentials = [
        { id: "cred-1", userId: "user-1", label: "A", clientId: "client-a" },
        { id: "cred-2", userId: "user-1", label: "B", clientId: "client-b" },
    ];

    it("returns the listed credential that is not in use", () => {
        expect(resolveEditingCredential(credentials, "cred-2", "cred-1")).toBe(credentials[1]);
    });

    it("returns the credential when nothing is connected", () => {
        expect(resolveEditingCredential(credentials, "cred-1", null)).toBe(credentials[0]);
    });

    it("returns null for the credential in use", () => {
        expect(resolveEditingCredential(credentials, "cred-1", "cred-1")).toBeNull();
    });

    it("returns null for an unknown id", () => {
        expect(resolveEditingCredential(credentials, "nope", null)).toBeNull();
    });

    it("returns null when the param is absent", () => {
        expect(resolveEditingCredential(credentials, undefined, null)).toBeNull();
    });
});
