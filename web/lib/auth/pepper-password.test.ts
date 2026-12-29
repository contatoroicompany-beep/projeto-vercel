import { describe, expect, it } from "vitest";
import { pepperPassword, readPasswordPeppers } from "./pepper-password";

const PEPPER_A = "a".repeat(32);
const PEPPER_B = "b".repeat(32);
const PEPPER_C = "c".repeat(32);

describe("pepperPassword", () => {
    it("is deterministic for the same password and pepper", () => {
        expect(pepperPassword("secret123", PEPPER_A)).toBe(pepperPassword("secret123", PEPPER_A));
    });

    it("changes with the pepper", () => {
        expect(pepperPassword("secret123", PEPPER_A)).not.toBe(pepperPassword("secret123", PEPPER_B));
    });

    it("changes with the password", () => {
        expect(pepperPassword("secret123", PEPPER_A)).not.toBe(pepperPassword("secret124", PEPPER_A));
    });

    it("never returns the raw password", () => {
        expect(pepperPassword("secret123", PEPPER_A)).not.toContain("secret123");
    });

    it("peppers the password exactly as typed, spaces included", () => {
        expect(pepperPassword("  padded  ", PEPPER_A)).not.toBe(pepperPassword("padded", PEPPER_A));
    });

    it("always returns 44 base64 characters, so bcrypt never truncates a long password", () => {
        const shortOutput = pepperPassword("x", PEPPER_A);
        const longOutput = pepperPassword("x".repeat(500), PEPPER_A);

        expect(shortOutput).toHaveLength(44);
        expect(longOutput).toHaveLength(44);
        expect(Buffer.byteLength(longOutput)).toBeLessThanOrEqual(72);
        expect(longOutput).not.toBe(pepperPassword("x".repeat(499), PEPPER_A));
    });
});

describe("readPasswordPeppers", () => {
    it("reads a single pepper as the current one, with no previous peppers", () => {
        expect(readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: PEPPER_A })).toEqual({
            current: PEPPER_A,
            previous: [],
        });
    });

    it("treats the first entry as current and the rest as previous, in order", () => {
        expect(readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: `${PEPPER_A},${PEPPER_B},${PEPPER_C}` })).toEqual({
            current: PEPPER_A,
            previous: [PEPPER_B, PEPPER_C],
        });
    });

    it("trims whitespace around each entry", () => {
        expect(readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: ` ${PEPPER_A} , ${PEPPER_B} ` })).toEqual({
            current: PEPPER_A,
            previous: [PEPPER_B],
        });
    });

    it.each([undefined, "", "   "])("fails loudly when the variable is missing or blank (%j)", (value) => {
        expect(() => readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: value })).toThrow(/AUTH_PASSWORD_PEPPERS/);
    });

    it("rejects an empty entry between commas", () => {
        expect(() => readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: `${PEPPER_A},,${PEPPER_B}` })).toThrow(
            /at least 32/,
        );
    });

    it("rejects a trailing comma", () => {
        expect(() => readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: `${PEPPER_A},` })).toThrow(/at least 32/);
    });

    it("rejects any entry shorter than 32 characters, even a previous one", () => {
        expect(() => readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: `${PEPPER_A},short` })).toThrow(/at least 32/);
        expect(() => readPasswordPeppers({ AUTH_PASSWORD_PEPPERS: "short" })).toThrow(/at least 32/);
    });
});
