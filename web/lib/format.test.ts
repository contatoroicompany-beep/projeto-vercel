import { describe, expect, it } from "vitest";
import { centsToInput, formatPct, formatPoints, formatRelative, fractionToPercentInput, parseLocaleNumber } from "./format";

describe("parseLocaleNumber", () => {
    it.each([
        ["16", 16],
        ["16,5", 16.5],
        ["16.5", 16.5],
        ["1.234,56", 1234.56],
        [" R$ 82,50 ", 82.5],
        ["25,60%", 25.6],
    ])("parses %s", (input, expected) => {
        expect(parseLocaleNumber(input)).toBe(expected);
    });

    it("returns null for empty or non-numeric input", () => {
        expect(parseLocaleNumber("")).toBeNull();
        expect(parseLocaleNumber("abc")).toBeNull();
    });
});

describe("percent and money round-trips", () => {
    it("shows fractions as pt-BR percent inputs and back", () => {
        expect(fractionToPercentInput(0.256)).toBe("25,60");
        expect(parseLocaleNumber(fractionToPercentInput(0.256))! / 100).toBeCloseTo(0.256, 10);
    });

    it("shows cents as pt-BR money inputs", () => {
        expect(centsToInput(8250)).toBe("82,50");
        expect(centsToInput(123456)).toBe("1.234,56");
    });

    it("formats percentages and percentage points", () => {
        expect(formatPct(0.214).replace(/\s/g, " ")).toBe("21,4%");
        expect(formatPoints(0.034)).toBe("3,4 p.p.");
    });
});

describe("formatRelative", () => {
    const now = new Date("2026-09-28T15:00:00Z");

    it("uses minutes and hours for recent times", () => {
        expect(formatRelative("2026-09-28T14:56:00Z", now)).toBe("há 4 min");
        expect(formatRelative("2026-09-28T12:00:00Z", now)).toBe("há 3 h");
    });

    it("says 'agora há pouco' under a minute", () => {
        expect(formatRelative("2026-09-28T14:59:30Z", now)).toBe("agora há pouco");
    });
});
