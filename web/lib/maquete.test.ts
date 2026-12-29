import { describe, expect, it } from "vitest";
import type { OverviewListing } from "@/lib/api-client";
import { layoutCity, layoutFence, layoutStock, loopPoint, marginTone, truckSpeed } from "./maquete";

function listing(mlb: string, revenue: number, marginPct: number | null = 0.2): OverviewListing {
    return { mlb, title: mlb, sku: null, units: 1, orders: 1, revenue, profit: 0, marginPct, incomplete: 0, lossMaking: 0 };
}

describe("maquete layout", () => {
    it("colors a building by its real margin", () => {
        expect(marginTone({ marginPct: 0.2 })).toBe("great");
        expect(marginTone({ marginPct: 0.1 })).toBe("ok");
        expect(marginTone({ marginPct: 0.02 })).toBe("thin");
        expect(marginTone({ marginPct: -0.01 })).toBe("loss");
        expect(marginTone({ marginPct: null })).toBe("unknown");
    });

    it("puts the top sellers on a centered grid, the best seller the tallest", () => {
        const city = layoutCity([listing("A", 40000), listing("B", 10000), listing("C", 2500), listing("D", 0)]);

        expect(city.map((b) => b.listing.mlb)).toEqual(["A", "B", "C"]);
        expect(city[0]!.height).toBeCloseTo(3.4);
        expect(city[0]!.height).toBeGreaterThan(city[1]!.height);
        // √ scale: a quarter of the revenue is half the extra height.
        expect(city[1]!.height - 0.25).toBeCloseTo((3.4 - 0.25) / 2);
        const xs = city.map((b) => b.x);
        expect(Math.min(...xs)).toBeCloseTo(-Math.max(...xs));
    });

    it("caps the city at the requested number of buildings", () => {
        expect(layoutCity(Array.from({ length: 40 }, (_, i) => listing(`M${i}`, 1000 - i)), 25)).toHaveLength(25);
    });

    it("scales the fence to the best day", () => {
        const fence = layoutFence([
            { day: "2026-10-01", revenue: 1000, profit: 100, units: 1 },
            { day: "2026-10-02", revenue: 500, profit: -10, units: 1 },
        ]);
        expect(fence[0]!.height).toBeCloseTo(1.46);
        expect(fence[1]!.height).toBeCloseTo(0.76);
    });

    it("shows stock that needs restocking first", () => {
        const item = (sku: string, qty: number, minStock: number | null, coverageDays: number | null) => ({
            sku, name: null, qty, minStock, location: null, unitsPerDay: 1, coverageDays,
        });
        const stacks = layoutStock([item("A", 300, null, 60), item("B", 4, 10, null), item("C", 50, null, 10), item("D", 90, null, 5)]);
        expect(stacks.map((s) => [s.sku, s.risk, s.boxes])).toEqual([
            ["D", "repor", 1],
            ["B", "repor", 1],
            ["C", "atencao", 1],
            ["A", "ok", 4],
        ]);
    });

    it("speeds the truck up with more orders per day", () => {
        expect(truckSpeed(300, 30)).toBeGreaterThan(truckSpeed(30, 30));
    });

    it("walks the rectangular loop edge by edge", () => {
        const at = (t: number) => {
            const p = loopPoint(t, 5, 4);
            return [Math.round(p.x * 1000) / 1000, Math.round(p.z * 1000) / 1000];
        };
        expect(at(0)).toEqual([-5, 4]);
        expect(at(10 / 36)).toEqual([5, 4]);
        expect(at(0.5)).toEqual([5, -4]);
        expect(at(1)).toEqual([-5, 4]);
    });
});
