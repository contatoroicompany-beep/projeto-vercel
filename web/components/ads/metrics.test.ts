import { describe, expect, it } from "vitest";
import { axisLabel, formatMetric, periodValue, relativeChange } from "./metrics";
import type { AdsPeriodStats } from "@/lib/api-client";

const stats = (over: Partial<AdsPeriodStats> = {}): AdsPeriodStats => ({
    days: 7, investCents: 10_000, revenueCents: 60_000, unitsAds: 5, roas: 6, acos: 1 / 6, totalRevenueCents: 100_000, organicRevenueCents: 40_000, tacos: 0.1, partialDays: 0, ...over,
});

describe("relativeChange", () => {
    it("calcula a variação e devolve null quando não há base (nunca divide por zero)", () => {
        expect(relativeChange(120, 100)).toBeCloseTo(0.2);
        expect(relativeChange(80, 100)).toBeCloseTo(-0.2);
        expect(relativeChange(10, 0)).toBeNull();
        expect(relativeChange(null, 100)).toBeNull();
        expect(relativeChange(100, null)).toBeNull();
        expect(relativeChange(-50, -100)).toBeCloseTo(0.5); // prejuízo diminuiu: melhora de 50%
    });
});

describe("periodValue", () => {
    it("período sem dias com dado não vira zero: vira vazio", () => {
        expect(periodValue(stats({ days: 0, investCents: 0 }), "invest")).toBeNull();
        expect(periodValue(stats(), "invest")).toBe(10_000);
        expect(periodValue(stats(), "tacos")).toBe(0.1);
        expect(periodValue(stats({ totalRevenueCents: null, tacos: null }), "totalRevenue")).toBeNull();
    });
});

describe("formatação", () => {
    it("valores e eixos", () => {
        expect(formatMetric("percent", 0.0831, 2)).toBe("8,31%");
        expect(formatMetric("ratio", 8.76)).toBe("8,76x");
        expect(formatMetric("count", 1234)).toBe("1.234");
        expect(formatMetric("money", null)).toBe("—");
        expect(axisLabel("money", 123_456)).toBe("R$ 1,2 mil");
        expect(axisLabel("money", 5_000)).toBe("R$ 50");
        expect(axisLabel("percent", 0.1)).toBe("10%");
    });
});
