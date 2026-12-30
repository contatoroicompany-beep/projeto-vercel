import { describe, expect, it, vi } from "vitest";
import type { AdsDayRow } from "../domain/ads.js";
import { commitImport, previewImport } from "./import.js";

const row = (over: Partial<AdsDayRow> = {}): AdsDayRow => ({
    day: "2026-12-01", adKey: "Kit 12", campaign: "Kit 12 (ROAS 5x)", roasTarget: 5, paused: false, keyword: null, page: null, position: null,
    investCents: 47_830, revenueCents: 457_349, unitsAds: 38, unitsOrganic: null, marginCents: null, note: null, isPartial: false, ...over,
});
const adj = (code: string) => ({ code, day: null, target: null, change: null, hypothesis: null, expected: null, rollback: null, beforeText: null, reviewOn: null, afterText: null, result: null, learning: null, status: null });

function repo(existing: AdsDayRow[] = [], codes: string[] = []) {
    const saveImport = vi.fn(async () => "imp-1");
    const impl = {
        listDaily: async () => existing,
        listAdjustments: async () => codes.map(adj),
        saveImport,
    };
    return { impl: impl as never, saveImport };
}

describe("importação", () => {
    it("a gravação é UMA chamada atômica (registro, linhas e ajustes juntos): falhar não deixa importação órfã", async () => {
        const { impl, saveImport } = repo();
        await commitImport(impl, "u", { rows: [row(), row({ day: "2026-12-02" })], adjustments: [adj("A00")], filename: "x.xlsx" });
        expect(saveImport).toHaveBeenCalledTimes(1);
        const [, input] = saveImport.mock.calls[0] as unknown as [string, { created: AdsDayRow[]; changed: AdsDayRow[]; adjustments: unknown[]; filename: string }];
        expect(input.created).toHaveLength(2);
        expect(input.changed).toHaveLength(0);
        expect(input.adjustments).toHaveLength(1);
        expect(input.filename).toBe("x.xlsx");
    });
    it("linha inválida (31/02) não é gravada e aparece na prévia", async () => {
        const { impl, saveImport } = repo();
        const { importId, preview } = await commitImport(impl, "u", { rows: [row(), row({ day: "2026-02-31" })], adjustments: [] });
        expect(importId).toBe("imp-1");
        expect(preview.invalid).toEqual([{ index: 1, key: "2026-02-31|Kit 12", reason: "data inválida" }]);
        const [, input] = saveImport.mock.calls[0] as unknown as [string, { created: AdsDayRow[] }];
        expect(input.created).toHaveLength(1);
    });
    it("prévia conta ajustes novos e já existentes; mesmo arquivo de novo não muda nada", async () => {
        const { impl } = repo([row()], ["A00"]);
        const { preview } = await previewImport(impl, "u", { rows: [row()], adjustments: [adj("A00"), adj("A01")] });
        expect(preview).toMatchObject({ created: 0, changed: 0, unchanged: 1, adjustmentsNew: 1, adjustmentsExisting: 1 });
    });
});
