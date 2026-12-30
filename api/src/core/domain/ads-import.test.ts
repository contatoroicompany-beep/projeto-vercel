import { describe, expect, it } from "vitest";
import type { AdsDayRow } from "./ads.js";
import { planImport, rowKey, validateRow } from "./ads-import.js";

const row = (over: Partial<AdsDayRow> = {}): AdsDayRow => ({
    day: "2026-12-01", adKey: "50x50 - Kit 12", campaign: "Kit 12 (ROAS 5x)", roasTarget: 5, paused: false, keyword: "tatame eva 50x50",
    page: null, position: null, investCents: 47_830, revenueCents: 457_349, unitsAds: 38, unitsOrganic: null, marginCents: null, note: null, isPartial: false, ...over,
});

describe("planImport", () => {
    it("importar o mesmo arquivo duas vezes não muda nada", () => {
        const existing = new Map([[rowKey(row()), row()]]);
        const plan = planImport(existing, [row()]);
        expect(plan).toMatchObject({ created: [], changed: [], unchanged: 1 });
    });
    it("linha nova vira 'criada'; valor diferente vira 'mudada' com os campos que mudaram", () => {
        const existing = new Map([[rowKey(row()), row()]]);
        const plan = planImport(existing, [row({ investCents: 83_056 }), row({ day: "2026-12-02" })]);
        expect(plan.created.map((r) => r.day)).toEqual(["2026-12-02"]);
        expect(plan.changed).toHaveLength(1);
        expect(plan.changed[0]!.fields).toEqual(["investCents"]);
        expect(plan.changed[0]!.before.investCents).toBe(47_830);
    });
    it("revisão do Mercado Livre (R$ 770,89 → R$ 830,56) vira mudança, nunca duplicata", () => {
        const existing = new Map([[rowKey(row()), row({ investCents: 77_089 })]]);
        const plan = planImport(existing, [row({ investCents: 83_056 })]);
        expect(plan.changed).toHaveLength(1);
        expect(plan.created).toHaveLength(0);
    });
    it("chave repetida no arquivo: vale a última e avisa", () => {
        const plan = planImport(new Map(), [row({ investCents: 1 }), row({ investCents: 2 })]);
        expect(plan.created).toHaveLength(1);
        expect(plan.created[0]!.investCents).toBe(2);
        expect(plan.duplicates).toEqual(["2026-12-01|50x50 - Kit 12"]);
    });
});

describe("validateRow", () => {
    it("rejeita data, anúncio e valores inválidos, sem corrigir em silêncio", () => {
        expect(validateRow(row())).toBeNull();
        expect(validateRow(row({ day: "1-Dec" }))).toBe("data inválida");
        expect(validateRow(row({ day: "2026-02-31" }))).toBe("data inválida");
        expect(validateRow(row({ day: "2026-13-45" }))).toBe("data inválida");
        expect(validateRow(row({ adKey: "  " }))).toBe("anúncio vazio");
        expect(validateRow(row({ investCents: -1 }))).toBe("investimento inválido");
        expect(validateRow(row({ revenueCents: 10.5 }))).toBe("faturamento inválido");
        expect(validateRow(row({ unitsAds: -3 }))).toBe("unidades inválidas");
    });
});
