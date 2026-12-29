import { describe, expect, it } from "vitest";
import { curveA } from "./abc-curve";

describe("curveA", () => {
    it("takes best sellers until 80% of revenue is covered", () => {
        expect(
            curveA([
                { mlb: "C", revenue: 100 },
                { mlb: "A", revenue: 600 },
                { mlb: "B", revenue: 300 },
                { mlb: "Z", revenue: 0 },
            ]),
        ).toEqual(["A", "B"]);
    });

    it("is empty without sales", () => {
        expect(curveA([])).toEqual([]);
    });
});
