import { describe, expect, it } from "vitest";
import { acos, addDays, breakevenAcos, breakevenRoas, evaluateAd, isRealDay, profitAfterAds, roas, tacos, windowStats, type AdsDayRow } from "./ads.js";

const row = (day: string, over: Partial<AdsDayRow> = {}): AdsDayRow => ({
    day, adKey: "50x50 - Kit 12", campaign: "Kit 12 (ROAS 5x)", roasTarget: 5, paused: false, keyword: null, page: null, position: null,
    investCents: 10_000, revenueCents: 60_000, unitsAds: 5, unitsOrganic: null, marginCents: null, note: null, isPartial: false, ...over,
});
const days = (from: string, count: number, over: Partial<AdsDayRow> = {}) => Array.from({ length: count }, (_, i) => row(addDays(from, i), over));
const ctx = { lastCompleteDay: "2026-12-10", accountRoas7d: 5, breakevenRoas: null as number | null, daysSinceChange: null as number | null };

describe("métricas (casos do casos-de-teste.json)", () => {
    it("TACOS de dezembro 1 a 25: R$ 29.279 sobre R$ 352.268 = 8,31%", () => {
        expect(tacos(2_927_900, 35_226_800)! * 100).toBeCloseTo(8.31, 2);
    });
    it("TACOS por participação: ACOS 13% × 67% do faturamento = 8,71%", () => {
        expect(0.13 * 0.67 * 100).toBeCloseTo(8.71, 2);
    });
    it("kit a R$ 78,99, recebe R$ 59,36, produto R$ 50,34: lucro 9,02, ACOS de equilíbrio 11,42%, ROAS de equilíbrio 8,76x", () => {
        const profit = 5936 - 5034; // centavos
        const margin = profit / 7899;
        expect(profit).toBe(902);
        expect(breakevenAcos(margin)! * 100).toBeCloseTo(11.42, 2);
        expect(breakevenRoas(margin)!).toBeCloseTo(8.76, 2);
    });
    it("ROAS 8,2x com equilíbrio 8,76x dá prejuízo de R$ 0,61 por venda anunciada", () => {
        // por venda: lucro 9,02 − Ads gasto por venda (preço ÷ ROAS = 78,99 ÷ 8,2)
        const result = 902 - 7899 / 8.2;
        expect(result / 100).toBeCloseTo(-0.61, 2);
    });
    it("lucro zero ou negativo não tem ROAS de equilíbrio (nunca vira número bonito)", () => {
        expect(breakevenRoas(0)).toBeNull();
        expect(breakevenRoas(-0.06)).toBeNull();
        expect(breakevenRoas(null)).toBeNull();
    });
    it("sem investimento não existe ROAS; sem receita não existe ACOS; sem total não existe TACOS", () => {
        expect(roas(0, 5000)).toBeNull();
        expect(acos(5000, 0)).toBeNull();
        expect(tacos(5000, null)).toBeNull();
        expect(tacos(5000, 0)).toBeNull();
    });
    it("lucro depois do Ads: margem desconhecida continua desconhecida", () => {
        expect(profitAfterAds(null, 10, 5000)).toBeNull();
        expect(profitAfterAds(902, 10, 5000)).toBe(4020);
    });
    it("addDays atravessa mês, ano e fevereiro", () => {
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
        expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
        expect(addDays("2028-03-01", -1)).toBe("2028-02-29");
    });
});

describe("isRealDay", () => {
    it("aceita datas que existem e recusa 31/02, mês 13, dia 0 e formato errado", () => {
        expect(isRealDay("2026-12-31")).toBe(true);
        expect(isRealDay("2028-02-29")).toBe(true);
        expect(isRealDay("2026-02-29")).toBe(false);
        expect(isRealDay("2026-02-31")).toBe(false);
        expect(isRealDay("2026-13-45")).toBe(false);
        expect(isRealDay("2026-12-00")).toBe(false);
        expect(isRealDay("1-Dec")).toBe(false);
    });
});

describe("evaluateAd (regras 7.3 e 7.4)", () => {
    it("abaixo do ROAS de equilíbrio é prejuízo, mesmo com ROAS 'alto'", () => {
        const signals = evaluateAd(days("2026-12-04", 7, { investCents: 10_000, revenueCents: 82_000 }), { ...ctx, breakevenRoas: 8.76 });
        expect(signals.find((s) => s.code === "below_breakeven")?.severity).toBe("critical");
        expect(signals.some((s) => s.code === "scale_candidate")).toBe(false);
    });
    it("sem custo avisa 'falta custo' e não diz que há lucro", () => {
        const signals = evaluateAd(days("2026-12-04", 7), ctx);
        expect(signals.map((s) => s.code)).toContain("no_breakeven");
        expect(signals.map((s) => s.code)).not.toContain("below_breakeven");
    });
    it("ACOS acima de 35% por 3 dias corridos corta (sem custo); 2 dias não", () => {
        const base = days("2026-12-04", 4); // ACOS 16,7%
        const bad = (d: string) => row(d, { investCents: 40_000, revenueCents: 100_000 }); // 40%
        expect(evaluateAd([...base, bad("2026-12-08"), bad("2026-12-09"), bad("2026-12-10")], ctx).map((s) => s.code)).toContain("cut_acos_35_3d");
        expect(evaluateAd([...base, row("2026-12-08"), bad("2026-12-09"), bad("2026-12-10")], ctx).map((s) => s.code)).not.toContain("cut_acos_35_3d");
    });
    it("os 3 dias precisam ser corridos: um dia faltando no meio não conta como 3 seguidos", () => {
        const bad = (d: string) => row(d, { investCents: 40_000, revenueCents: 100_000 });
        expect(evaluateAd([bad("2026-12-04"), bad("2026-12-08"), bad("2026-12-10")], ctx).map((s) => s.code)).not.toContain("cut_acos_35_3d");
    });
    it("com custo conhecido o limite é o ACOS de equilíbrio do anúncio, não 35%", () => {
        // margem 12% → equilíbrio 8,33x → ACOS de equilíbrio 12%. ACOS de 20% por 3 dias já corta, mesmo abaixo de 35%.
        const ok = (d: string) => row(d, { investCents: 20_000, revenueCents: 100_000 }); // ACOS 20%, ROAS 5x
        const history = [ok("2026-12-08"), ok("2026-12-09"), ok("2026-12-10")];
        expect(evaluateAd(history, { ...ctx, breakevenRoas: 8.33 }).map((s) => s.code)).toContain("cut_acos_35_3d");
        // margem 40% → ACOS de equilíbrio 40%: ACOS de 38% não corta.
        const fine = (d: string) => row(d, { investCents: 38_000, revenueCents: 100_000 });
        expect(evaluateAd([fine("2026-12-08"), fine("2026-12-09"), fine("2026-12-10")], { ...ctx, breakevenRoas: 2.5 }).map((s) => s.code)).not.toContain("cut_acos_35_3d");
    });
    it("gasto sem nenhuma venda em 3 dias seguidos conta como acima do limite", () => {
        const none = (d: string) => row(d, { investCents: 3_000, revenueCents: 0, unitsAds: 0 });
        expect(evaluateAd([none("2026-12-08"), none("2026-12-09"), none("2026-12-10")], ctx).map((s) => s.code)).toContain("cut_acos_35_3d");
    });
    it("volume mínimo: menos de R$ 60 em 3 dias é ruído e não corta", () => {
        const tiny = (d: string) => row(d, { investCents: 1_000, revenueCents: 2_000 }); // ACOS 50%, mas só R$ 30
        expect(evaluateAd([tiny("2026-12-08"), tiny("2026-12-09"), tiny("2026-12-10")], ctx).map((s) => s.code)).not.toContain("cut_acos_35_3d");
    });
    it("prejuízo ANTES do Ads não é 'falta custo': sinal crítico e nunca candidato a crescer", () => {
        const great = days("2026-12-04", 7, { investCents: 10_000, revenueCents: 120_000, unitsAds: 8 }); // ROAS 12, ótimo no papel
        const codes = evaluateAd(great, { ...ctx, accountRoas7d: 5, breakevenRoas: null, lossBeforeAds: true }).map((s) => s.code);
        expect(codes).toContain("loss_before_ads");
        expect(codes).not.toContain("scale_candidate");
        expect(codes).not.toContain("no_breakeven");
    });
    it("mais de R$ 100 em 7 dias sem venda corta; exatamente R$ 100 não", () => {
        const noSale = (invest: number) => days("2026-12-04", 7, { investCents: invest, revenueCents: 0, unitsAds: 0 });
        expect(evaluateAd(noSale(1_500), ctx).map((s) => s.code)).toContain("cut_spend_without_sale_7d"); // 7 × 15 = 105
        expect(evaluateAd(noSale(1_000), { ...ctx }).map((s) => s.code)).not.toContain("cut_spend_without_sale_7d"); // 70
    });
    it("candidato a crescer: ROAS ≥ 1,3× a conta, com volume, acima do equilíbrio", () => {
        const good = days("2026-12-04", 7, { investCents: 10_000, revenueCents: 90_000, unitsAds: 4 }); // ROAS 9, 28 vendas
        expect(evaluateAd(good, { ...ctx, accountRoas7d: 5, breakevenRoas: 6 }).map((s) => s.code)).toContain("scale_candidate");
        expect(evaluateAd(good, { ...ctx, accountRoas7d: 5, breakevenRoas: 9.5 }).map((s) => s.code)).not.toContain("scale_candidate");
    });
    it("pouco volume não escala", () => {
        const few = days("2026-12-04", 7, { investCents: 1_000, revenueCents: 9_000, unitsAds: 0 });
        expect(evaluateAd(few, ctx).map((s) => s.code)).not.toContain("scale_candidate");
    });
    it("dia parcial nunca entra nas contas", () => {
        const history = [...days("2026-12-04", 7, { investCents: 1_000 }), row("2026-12-11", { investCents: 999_999_00, isPartial: true })];
        const stats = windowStats(history.filter((r) => !r.isPartial));
        expect(stats.investCents).toBe(7_000);
        expect(evaluateAd(history, { ...ctx, lastCompleteDay: "2026-12-10" }).some((s) => s.code === "cut_spend_without_sale_7d")).toBe(false);
    });
    it("travou por mudança recente: espera 7 dias, salvo prejuízo claro", () => {
        const recent = evaluateAd(days("2026-12-04", 7), { ...ctx, daysSinceChange: 3 });
        expect(recent.find((s) => s.code === "learning_lock")?.severity).toBe("info");
        const loss = evaluateAd(days("2026-12-04", 7, { revenueCents: 40_000 }), { ...ctx, breakevenRoas: 8, daysSinceChange: 3 });
        expect(loss.find((s) => s.code === "learning_lock")?.severity).toBe("warning");
    });
    it("posição caiu mais de 5 lugares em 7 dias avisa; 5 lugares não", () => {
        const withPos = (start: number, end: number) => days("2026-12-04", 7).map((r, i) => ({ ...r, position: i === 0 ? start : i === 6 ? end : null }));
        expect(evaluateAd(withPos(10, 17), ctx).map((s) => s.code)).toContain("position_dropped");
        expect(evaluateAd(withPos(10, 15), ctx).map((s) => s.code)).not.toContain("position_dropped");
    });
    it("ROAS baixo com posição subindo: está comprando ranking", () => {
        const history = days("2026-12-04", 7, { investCents: 10_000, revenueCents: 30_000 }).map((r, i) => ({ ...r, position: i === 0 ? 20 : i === 6 ? 12 : null }));
        expect(evaluateAd(history, { ...ctx, accountRoas7d: 6 }).map((s) => s.code)).toContain("buying_ranking");
    });
    it("anúncio sem gasto nos 7 dias, mas com histórico, avisa que parou de gastar", () => {
        const history = [...days("2026-11-20", 5), ...days("2026-12-04", 7, { investCents: 0, revenueCents: 0, unitsAds: 0 })];
        expect(evaluateAd(history, ctx).map((s) => s.code)).toEqual(["stopped_spending"]);
    });
});
