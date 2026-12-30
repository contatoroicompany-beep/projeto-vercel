import { describe, expect, it } from "vitest";
import { addDays, type AdsDayRow } from "../domain/ads.js";
import { ProductCostNotFoundError } from "../domain/errors.js";
import { buildAdsOverview, buildPlan, comparePeriod, daysBetween, eachDay, samePeriodLastDay, shiftMonth, type AdsOverviewDeps } from "./overview.js";

const row = (day: string, adKey: string, over: Partial<AdsDayRow> = {}): AdsDayRow => ({
    day, adKey, campaign: `${adKey} (ROAS 5x)`, roasTarget: 5, paused: false, keyword: null, page: null, position: null,
    investCents: 10_000, revenueCents: 60_000, unitsAds: 5, unitsOrganic: null, marginCents: null, note: null, isPartial: false, ...over,
});
const span = (from: string, n: number, adKey: string, over: Partial<AdsDayRow> = {}) => Array.from({ length: n }, (_, i) => row(addDays(from, i), adKey, over));

function build(rows: AdsDayRow[], opts: { map?: Record<string, string>; costMissing?: boolean; price?: number; margin?: boolean; period?: { from?: string; to?: string; compare?: "previous" | "month" | "none" } } = {}) {
    const deps: AdsOverviewDeps = {
        adsRepository: {
            dailyRange: async () => (rows.length ? { from: rows.map((r) => r.day).sort()[0]!, to: rows.map((r) => r.day).sort().at(-1)! } : null),
            listDaily: async (_u: string, from: string, to: string) => rows.filter((r) => r.day >= from && r.day <= to),
            listAdjustments: async () => [],
            getAdMap: async () => new Map(Object.entries(opts.map ?? {})),
        } as never,
        salesRepository: {
            listOrderLines: async (_u: string, start: Date, end: Date) => {
                // R$ 1.000 de pedidos por dia, ao meio-dia de Brasília
                const lines = [];
                for (let t = start.getTime(); t < end.getTime(); t += 86_400_000) {
                    lines.push({ orderedAt: new Date(t + 15 * 3_600_000), quantity: 10, unitPrice: 10_000 });
                }
                return lines as never;
            },
            listStats: async () => (opts.price ? ([{ mlb: "MLB1", averagePrice: opts.price }] as never) : []),
        },
        pricingRepository: {
            getComputeInput: async () => {
                if (opts.costMissing) throw new ProductCostNotFoundError("sem custo");
                return {
                    productCost: { finalCost: 5_000, shippingCost: 0, shippingTaxCredit: 0 },
                    parameters: { commissionRate: 0.12, commissionCreditRate: 0, salesTaxRate: 0.1, floorMarginPct: 0.05, targetMarginPct: 0.1 },
                    formulaVersion: "v1",
                } as never;
            },
        },
    };
    return buildAdsOverview(deps, "u1", { today: "2026-12-30", ...opts.period });
}

describe("buildAdsOverview", () => {
    it("sem dados importados: tela vazia, nunca zeros", async () => {
        const result = await build([]);
        expect(result).toMatchObject({ empty: true, series: [], ads: [], plan: [] });
    });
    it("TACOS usa o faturamento total dos pedidos; ROAS e ACOS usam a receita atribuída", async () => {
        const result = await build(span("2026-12-01", 14, "Kit 12"));
        const day = result.series.at(-1)!;
        expect(day.roas).toBeCloseTo(6);
        expect(day.acos).toBeCloseTo(1 / 6);
        expect(day.totalRevenueCents).toBe(100_000);
        expect(day.tacos).toBeCloseTo(0.1); // 100 ÷ 1.000
        expect(day.organicRevenueCents).toBe(40_000);
    });
    it("dia parcial é marcado, fica fora da base das regras e só entra no período quando pedido", async () => {
        const rows = [...span("2026-12-01", 13, "Kit 12"), row("2026-12-14", "Kit 12", { isPartial: true, investCents: 1 })];
        const padrao = await build(rows);
        expect(padrao.lastCompleteDay).toBe("2026-12-13");
        expect(padrao.period).toMatchObject({ from: "2026-12-07", to: "2026-12-13" });
        expect(padrao.includesPartial).toBe(false);
        const comHoje = await build(rows, { period: { from: "2026-12-14", to: "2026-12-14", compare: "previous" } });
        expect(comHoje.series).toHaveLength(1);
        expect(comHoje.series[0]).toMatchObject({ day: "2026-12-14", partial: true, investCents: 1 });
        expect(comHoje.includesPartial).toBe(true);
        expect(comHoje.account!.period.partialDays).toBe(1);
        // a base das regras (7 dias completos) não muda por causa do dia parcial
        expect(comHoje.ads[0]!.last7.investCents).toBe(7 * 10_000);
    });
    it("pedidos de um dia que não foram importados deixam o TACOS vazio, não zero", async () => {
        const deps = { listOrderLines: async () => [], listStats: async () => [] };
        const out = await buildAdsOverview(
            {
                adsRepository: { dailyRange: async () => ({ from: "2026-12-01", to: "2026-12-14" }), listDaily: async () => span("2026-12-01", 14, "Kit 12"), listAdjustments: async () => [], getAdMap: async () => new Map() } as never,
                salesRepository: deps as never,
                pricingRepository: { getComputeInput: async () => { throw new ProductCostNotFoundError("x"); } },
            },
            "u1",
        );
        expect(out.series.at(-1)!.tacos).toBeNull();
        expect(out.series.at(-1)!.totalRevenueCents).toBeNull();
    });
    it("anúncio vinculado com custo: calcula equilíbrio e acusa prejuízo quando o ROAS fica abaixo", async () => {
        // preço R$ 100: líquido 100×(1−0,12−0,10)=78 − custo 50 = 28 → margem 28% → equilíbrio 3,57x
        const rows = span("2026-12-01", 14, "Kit 12", { investCents: 10_000, revenueCents: 30_000 }); // ROAS 3x
        const result = await build(rows, { map: { "Kit 12": "MLB1" }, price: 10_000 });
        const ad = result.ads[0]!;
        expect(ad.marginBeforeAds).toBeCloseTo(0.28, 4);
        expect(ad.breakevenRoas).toBeCloseTo(3.5714, 3);
        expect(ad.signals.map((s) => s.code)).toContain("below_breakeven");
        expect(ad.profit7AfterAdsCents).toBe(2800 * 5 * 7 - 10_000 * 7);
        const raise = result.plan.find((item) => item.kind === "raise_target")!;
        expect(raise).toMatchObject({ severity: "critical", change: { from: "5,0x", to: "4,5x" } });
        expect(raise.title).toContain("5,0x → 4,5x"); // ceil(3,57×2)/2 + 0,5 = 4,5
        // Neste cenário o lucro de 7 dias é positivo (28 × 5 vendas × 7 − R$ 700), então não há prejuízo por dia a apontar.
        expect(raise.impactPerDayCents).toBeNull();
        // ACOS de 33% fica acima do equilíbrio (28%) por 3 dias seguidos, com R$ 300: também há item de corte, com R$ 100/dia em jogo.
        expect(result.plan.find((item) => item.kind === "cut")!.impactPerDayCents).toBe(10_000);
    });
    it("sem custo: lucro desconhecido, nunca zero, e o plano pede o custo", async () => {
        const rows = span("2026-12-01", 14, "Kit 12");
        const result = await build(rows, { map: { "Kit 12": "MLB1" }, price: 10_000, costMissing: true });
        const ad = result.ads[0]!;
        expect(ad.marginBeforeAds).toBeNull();
        expect(ad.profit7AfterAdsCents).toBeNull();
        expect(result.plan.map((p) => p.kind)).toContain("review_cost");
    });
    it("anúncio sem vínculo com o MLB aparece na lista de pendentes", async () => {
        const result = await build(span("2026-12-01", 14, "Kit 12"));
        expect(result.unmappedAds).toEqual(["Kit 12"]);
    });
});

describe("prejuízo antes do Ads", () => {
    it("margem negativa vira 'perde dinheiro na venda', nunca 'falta custo', e o plano manda pausar e corrigir", async () => {
        // preço R$ 100: líquido 78 − custo 90 = −12 → margem −12%
        const rows = span("2026-12-01", 14, "Kit 12", { investCents: 10_000, revenueCents: 120_000, unitsAds: 8 }); // ROAS 12x
        const deps: AdsOverviewDeps = {
            adsRepository: { dailyRange: async () => ({ from: "2026-12-01", to: "2026-12-14" }), listDaily: async () => rows, listAdjustments: async () => [], getAdMap: async () => new Map([["Kit 12", "MLB1"]]) } as never,
            salesRepository: { listOrderLines: async () => [], listStats: async () => [{ mlb: "MLB1", averagePrice: 10_000 }] as never },
            pricingRepository: {
                getComputeInput: async () =>
                    ({
                        productCost: { finalCost: 9_000, shippingCost: 0, shippingTaxCredit: 0 },
                        parameters: { commissionRate: 0.12, commissionCreditRate: 0, salesTaxRate: 0.1, floorMarginPct: 0.05, targetMarginPct: 0.1 },
                        formulaVersion: "v1",
                    }) as never,
            },
        };
        const result = await buildAdsOverview(deps, "u1");
        const codes = result.ads[0]!.signals.map((s) => s.code);
        expect(codes).toContain("loss_before_ads");
        expect(codes).not.toContain("no_breakeven");
        expect(codes).not.toContain("scale_candidate");
        expect(result.plan[0]).toMatchObject({ kind: "fix_offer", severity: "critical" });
        expect(result.plan.map((p) => p.kind)).not.toContain("scale");
    });
});

describe("TACOS e comparativo mensal", () => {
    it("TACOS dos 7 dias só usa o faturamento dos dias que têm Ads (dia faltando não infla a base)", async () => {
        // Ads importado só em 5 dos 7 dias; pedidos existem nos 7. O TACOS tem de usar o total dos 5 dias.
        const all = span("2026-12-01", 14, "Kit 12");
        const rows = all.filter((r) => !["2026-12-09", "2026-12-10"].includes(r.day)); // dois dias da janela sem Ads importado
        const result = await build(rows);
        const last7 = result.account!.last7;
        expect(last7.days).toBe(5);
        expect(last7.totalRevenueCents).toBe(5 * 100_000); // 5 dias × R$ 1.000, não 7
        expect(last7.tacos).toBeCloseTo((5 * 10_000) / (5 * 100_000));
    });
    it("mês anterior entra só até o mesmo dia do mês (mesmo número de dias)", () => {
        expect(samePeriodLastDay("2026-11", "2026-12-15")).toBe("2026-11-15");
        expect(samePeriodLastDay("2026-02", "2026-03-31")).toBe("2026-02-28");
        expect(samePeriodLastDay("2028-02", "2028-03-31")).toBe("2028-02-29");
        expect(samePeriodLastDay("2026-12", "2027-01-05")).toBe("2026-12-05");
    });
});

describe("buildPlan", () => {
    it("dentro da mesma gravidade, o que mexe com mais dinheiro por dia vem primeiro", () => {
        const loss = (adKey: string, investCents: number): never =>
            ({
                adKey, roasTarget: 5, breakevenRoas: 8, daysSinceChange: null, profit7AfterAdsCents: -investCents, mlb: "MLB1",
                last7: { investCents, unitsAds: 1 }, signals: [{ code: "below_breakeven", severity: "critical", text: "t" }],
            }) as never;
        const plan = buildPlan([loss("Pequeno", 7_000), loss("Grande", 70_000)]);
        expect(plan.map((p) => p.adKey)).toEqual(["Grande", "Pequeno"]);
        expect(plan[0]!.impactPerDayCents).toBe(10_000);
    });
    it("numera do mais grave ao menos grave", () => {
        const ad = (adKey: string, code: "below_breakeven" | "scale_candidate"): never =>
            ({
                adKey, roasTarget: 5, breakevenRoas: 8, daysSinceChange: null, last7: { investCents: 100, unitsAds: 1 },
                signals: [{ code, severity: code === "scale_candidate" ? "good" : "critical", text: "t" }],
            }) as never;
        const plan = buildPlan([ad("B", "scale_candidate"), ad("A", "below_breakeven")]);
        expect(plan.map((p) => [p.n, p.adKey, p.kind])).toEqual([[1, "A", "raise_target"], [2, "B", "scale"]]);
    });
});


describe("período livre e comparação", () => {
    const rows = span("2026-11-01", 60, "Kit 12"); // 01/11 a 30/12

    it("shiftMonth e comparePeriod: mesmo dia do mês anterior, com ajuste de fim de mês", () => {
        expect(shiftMonth("2026-12-15", -1)).toBe("2026-11-15");
        expect(shiftMonth("2026-03-31", -1)).toBe("2026-02-28");
        expect(shiftMonth("2028-03-31", -1)).toBe("2028-02-29");
        expect(shiftMonth("2026-01-10", -1)).toBe("2025-12-10");
        expect(comparePeriod("2026-12-08", "2026-12-14", "previous")).toEqual({ from: "2026-12-01", to: "2026-12-07" });
        expect(comparePeriod("2026-12-14", "2026-12-14", "previous")).toEqual({ from: "2026-12-13", to: "2026-12-13" });
        expect(comparePeriod("2026-12-01", "2026-12-15", "month")).toEqual({ from: "2026-11-01", to: "2026-11-15" });
        expect(comparePeriod("2026-12-01", "2026-12-15", "none")).toBeNull();
        expect(daysBetween("2026-12-01", "2026-12-31")).toBe(31);
        expect(eachDay("2026-12-30", "2027-01-02")).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    });
    it("30 dias com comparação do período anterior: mesma quantidade de dias nos dois lados", async () => {
        const result = await build(rows, { period: { from: "2026-12-01", to: "2026-12-30", compare: "previous" } });
        expect(result.period).toEqual({ from: "2026-12-01", to: "2026-12-30", days: 30 });
        expect(result.compare).toEqual({ from: "2026-11-01", to: "2026-11-30", mode: "previous" });
        expect(result.series).toHaveLength(30);
        expect(result.compareSeries).toHaveLength(30);
        expect(result.account!.period.days).toBe(30);
        expect(result.account!.compare!.days).toBe(30);
        expect(result.account!.period.investCents).toBe(30 * 10_000);
        expect(result.account!.compare!.investCents).toBe(30 * 10_000);
    });
    it("comparar com o mesmo trecho do mês anterior e sem comparação", async () => {
        const month = await build(rows, { period: { from: "2026-12-01", to: "2026-12-10", compare: "month" } });
        expect(month.compare).toMatchObject({ from: "2026-11-01", to: "2026-11-10", mode: "month" });
        const none = await build(rows, { period: { from: "2026-12-01", to: "2026-12-10", compare: "none" } });
        expect(none.compare).toBeNull();
        expect(none.account!.compare).toBeNull();
        expect(none.compareSeries).toEqual([]);
    });
    it("dia sem Ads importado no período aparece como 'sem dado' (null), nunca como zero", async () => {
        const gap = rows.filter((r) => r.day !== "2026-12-05");
        const result = await build(gap, { period: { from: "2026-12-03", to: "2026-12-07", compare: "none" } });
        const missing = result.series.find((point) => point.day === "2026-12-05")!;
        expect(missing).toMatchObject({ hasData: false, investCents: null, adsRevenueCents: null, roas: null, tacos: null });
        expect(result.account!.period.days).toBe(4);
        expect(result.ads[0]!.daily.find((point) => point.day === "2026-12-05")).toMatchObject({ investCents: null, roas: null });
    });
    it("hoje sem nenhum dado: período vazio com números nulos, sem quebrar", async () => {
        const result = await build(rows, { period: { from: "2026-12-31", to: "2026-12-31", compare: "previous" } });
        expect(result.empty).toBe(false);
        expect(result.account!.period).toMatchObject({ days: 0, investCents: 0, roas: null, acos: null, tacos: null });
        expect(result.series).toEqual([expect.objectContaining({ day: "2026-12-31", hasData: false, investCents: null })]);
    });
    it("período invertido ou maior que 366 dias não é calculado", async () => {
        expect((await build(rows, { period: { from: "2026-12-10", to: "2026-12-01" } })).empty).toBe(true);
        expect((await build(rows, { period: { from: "2025-01-01", to: "2026-12-30" } })).empty).toBe(true);
    });
    it("por anúncio: série diária, período e comparação, e lucro do período só com custo", async () => {
        const result = await build(rows, { map: { "Kit 12": "MLB1" }, price: 10_000, period: { from: "2026-12-01", to: "2026-12-07", compare: "previous" } });
        const ad = result.ads[0]!;
        expect(ad.daily).toHaveLength(7);
        expect(ad.period.investCents).toBe(7 * 10_000);
        expect(ad.comparePeriod!.investCents).toBe(7 * 10_000);
        expect(ad.profitPeriodAfterAdsCents).toBe(2800 * 5 * 7 - 10_000 * 7);
    });
    it("os sinais e o plano usam sempre os 7 dias completos, mesmo com outro período na tela", async () => {
        const a = await build(rows, { map: { "Kit 12": "MLB1" }, price: 10_000, period: { from: "2026-12-29", to: "2026-12-30" } });
        const b = await build(rows, { map: { "Kit 12": "MLB1" }, price: 10_000, period: { from: "2026-11-01", to: "2026-12-30" } });
        expect(a.plan).toEqual(b.plan);
        expect(a.ads[0]!.signals).toEqual(b.ads[0]!.signals);
    });
});
