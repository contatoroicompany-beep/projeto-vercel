import { describe, expect, it } from "vitest";
import { formatBrl } from "./format-brl";

describe("formatBrl", () => {
    it.each([
        [1050, "R$ 10,50"],
        [0, "R$ 0,00"],
        [389997, "R$ 3.899,97"],
    ])("formats %s cents as %s", (cents, expected) => {
        expect(formatBrl(cents)).toBe(expected);
    });
});
