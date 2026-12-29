import { describe, expect, it } from "vitest";
import { describeMissing, listingTypeLabel, moneyField, parseSheetImport, percentField } from "./listing-sheet";

describe("listing sheet helpers", () => {
    it("names ML listing types the way sellers know them", () => {
        expect(listingTypeLabel("gold_special")).toBe("Clássico");
        expect(listingTypeLabel("gold_pro")).toBe("Premium");
        expect(listingTypeLabel(null)).toBe("—");
    });

    it("lists what a sheet misses in plain Portuguese", () => {
        expect(describeMissing(["tax"])).toBe("imposto");
        expect(describeMissing(["tax", "floor_margin", "target_margin"])).toBe("imposto, margem mínima e margem alvo");
    });

    it("reads percent and money fields, telling empty apart from invalid", () => {
        expect(percentField("8,5")).toBe(0.085);
        expect(percentField("11.2%")).toBe(0.112);
        expect(percentField("")).toBeUndefined();
        expect(percentField("100")).toBeNull();
        expect(moneyField("R$ 1,50")).toBe(150);
        expect(moneyField("abc")).toBeNull();
    });
});

describe("parseSheetImport", () => {
    it("parses MLB rows with tax, margins and extra cost, leaving empty cells untouched", () => {
        const result = parseSheetImport(
            "﻿MLB;IMPOSTO;MARGEM_MIN;MARGEM_ALVO;CUSTO_EXTRA\nmlb-5873990312;8,5;10;20;1,50\nMLB4412093381;11,2;;;\n",
        );

        expect(result.rows).toEqual([
            { mlb: "MLB5873990312", taxRate: 0.085, floorMarginPct: 0.1, targetMarginPct: 0.2, extraCost: 150 },
            { mlb: "MLB4412093381", taxRate: 0.112 },
        ]);
        expect(result.skipped).toEqual([]);
    });

    it("skips rows with an invalid MLB, an invalid value, or nothing to change", () => {
        const result = parseSheetImport("mlb,imposto\nSKU-1,8\nMLB1,abc\nMLB2,\nMLB3,9");

        expect(result.rows).toEqual([{ mlb: "MLB3", taxRate: 0.09 }]);
        expect(result.skipped).toEqual([2, 3, 4]);
    });

    it("rejects a sheet without an MLB column", () => {
        expect(parseSheetImport("SKU;IMPOSTO\nA;8").rows).toEqual([]);
    });
});
