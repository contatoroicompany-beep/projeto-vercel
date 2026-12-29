import { describe, expect, it } from "vitest";
import { MINIMUM_PASSWORD_LENGTH, validatePasswordLength } from "./password-policy";

describe("validatePasswordLength", () => {
    it("requires at least 8 characters", () => {
        expect(MINIMUM_PASSWORD_LENGTH).toBe(8);
    });

    it("accepts a password with exactly the minimum length", () => {
        expect(validatePasswordLength("12345678")).toBeNull();
    });

    it("accepts longer passwords", () => {
        expect(validatePasswordLength("x".repeat(500))).toBeNull();
    });

    it.each(["", "1234567"])("rejects a shorter password (%j) with a Portuguese message", (password) => {
        expect(validatePasswordLength(password)).toBe("A senha deve ter pelo menos 8 caracteres.");
    });
});
