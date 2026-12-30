import {
    acos, addDays, breakevenAcos, breakevenRoas, evaluateAd, profitAfterAds, roas, tacos, windowStats,
    type AdSignal, type AdsAdjustment, type AdsDayRow, type WindowStats,
} from "../domain/ads.js";
import { PricingParametersNotFoundError, ProductCostNotFoundError } from "../domain/errors.js";
import { toCents } from "../domain/money.js";
import type { AdsRepository } from "../ports/ads-repository.js";
import type { PricingRepository } from "../ports/pricing-repository.js";
import type { SalesRepository } from "../ports/sales-repository.js";
import { marginAtPrice } from "../engine/pricing/v1/formula.js";

export interface AdsOverviewDeps {
    adsRepository: AdsRepository;
    salesRepository: Pick<SalesRepository, "listOrderLines" | "listStats">;
    pricingRepository: Pick<PricingRepository, "getComputeInput">;
}

export type CompareMode = "previous" | "month" | "none";

export interface PeriodStats extends WindowStats {
    /** Faturamento total dos pedidos nos dias do período que têm Ads (null = pedidos de algum desses dias não importados). */
    totalRevenueCents: number | null;
    /** Total − receita do Ads (null quando o total é desconhecido ou menor que a receita atribuída). */
    organicRevenueCents: number | null;
    tacos: number | null;
    /** Dias parciais incluídos neste período (o dia corrente ainda não fechou). */
    partialDays: number;
}

/** Um dia do período. Dia sem Ads importado tem `hasData: false` e valores null: nunca zero. */
export interface DaySeriesPoint {
    day: string;
    hasData: boolean;
    investCents: number | null;
    adsRevenueCents: number | null;
    unitsAds: number | null;
    roas: number | null;
    acos: number | null;
    /** Faturamento total dos pedidos do dia (null = pedidos desse dia ainda não importados). */
    totalRevenueCents: number | null;
    /** Total − Ads. null quando o total não existe ou é menor que a receita atribuída (atribuição inclui outros itens). */
    organicRevenueCents: number | null;
    tacos: number | null;
    partial: boolean;
}

export interface AdDailyPoint {
    day: string;
    investCents: number | null;
    revenueCents: number | null;
    unitsAds: number | null;
    roas: number | null;
    acos: number | null;
    position: number | null;
    partial: boolean;
}

export interface AdSummary {
    adKey: string;
    mlb: string | null;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    /** Período escolhido (inclui dia parcial, sinalizado em `includesPartial`). */
    period: WindowStats;
    comparePeriod: WindowStats | null;
    daily: AdDailyPoint[];
    /** Últimos 7 dias completos: base dos sinais e do plano (as regras são definidas nessa janela). */
    last7: WindowStats;
    prev7: WindowStats;
    position: { current: number | null; page: number | null; delta7: number | null };
    /** Margem antes do Ads (fração do preço) e o que depende dela. null = falta custo, imposto ou vínculo. */
    marginBeforeAds: number | null;
    averagePriceCents: number | null;
    unitProfitCents: number | null;
    breakevenRoas: number | null;
    breakevenAcos: number | null;
    /** Lucro do período depois do Ads (null = margem desconhecida). */
    profitPeriodAfterAdsCents: number | null;
    /** Lucro dos últimos 7 dias depois do Ads (null = margem desconhecida). */
    profit7AfterAdsCents: number | null;
    daysSinceChange: number | null;
    signals: AdSignal[];
}

export type PlanKind = "raise_target" | "cut" | "scale" | "review_cost" | "watch" | "fix_offer";

export interface PlanItem {
    n: number;
    adKey: string;
    kind: PlanKind;
    severity: AdSignal["severity"];
    title: string;
    reason: string;
    /** O que muda, de → para (null quando o item é uma tarefa, não um valor). */
    change: { from: string; to: string } | null;
    /** R$ por dia em jogo: prejuízo evitado, verba em risco ou gasto sem lucro conhecido. null = não dá para estimar. */
    impactPerDayCents: number | null;
    /** Há mudança recente: só com aprovação explícita (regra dos 7 dias). */
    locked: boolean;
}

export interface AdsOverview {
    empty: boolean;
    /** Intervalo de dias com dados importados. */
    range: { from: string; to: string } | null;
    today: string;
    lastCompleteDay: string | null;
    period: { from: string; to: string; days: number } | null;
    compare: { from: string; to: string; mode: Exclude<CompareMode, "none"> } | null;
    includesPartial: boolean;
    series: DaySeriesPoint[];
    compareSeries: DaySeriesPoint[];
    account: {
        period: PeriodStats;
        compare: PeriodStats | null;
        last7: PeriodStats;
        prev7: PeriodStats;
        month: { key: string; investCents: number; adsRevenueCents: number; totalRevenueCents: number | null; tacos: number | null };
        prevMonth: { key: string; investCents: number; adsRevenueCents: number; totalRevenueCents: number | null; tacos: number | null } | null;
    } | null;
    ads: AdSummary[];
    plan: PlanItem[];
    unmappedAds: string[];
}

/** Último dia do mês anterior com o mesmo "dia do mês" do período atual (limitado ao tamanho do mês). */
export function samePeriodLastDay(prevMonthKey: string, lastCompleteDay: string): string {
    const dayOfMonth = Number(lastCompleteDay.slice(8, 10));
    const daysInPrev = Number(addDays(`${addDays(`${prevMonthKey}-01`, 32).slice(0, 7)}-01`, -1).slice(8, 10));
    return `${prevMonthKey}-${String(Math.min(dayOfMonth, daysInPrev)).padStart(2, "0")}`;
}

/** O mesmo dia do mês, `delta` meses antes (limitado ao tamanho do mês). 31/03 − 1 mês = 28/02 (ou 29). */
export function shiftMonth(day: string, delta: number): string {
    const [y, m, d] = day.split("-").map(Number) as [number, number, number];
    const target = new Date(Date.UTC(y, m - 1 + delta, 1));
    const daysInTarget = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
    return `${target.getUTCFullYear()}-${String(target.getUTCMonth() + 1).padStart(2, "0")}-${String(Math.min(d, daysInTarget)).padStart(2, "0")}`;
}

export function daysBetween(from: string, to: string): number {
    return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
}

export function eachDay(from: string, to: string): string[] {
    const out: string[] = [];
    for (let day = from; day <= to; day = addDays(day, 1)) out.push(day);
    return out;
}

/** Período de comparação: o mesmo número de dias logo antes, ou o mesmo trecho do mês anterior. */
export function comparePeriod(from: string, to: string, mode: CompareMode): { from: string; to: string } | null {
    if (mode === "none") return null;
    if (mode === "month") return { from: shiftMonth(from, -1), to: shiftMonth(to, -1) };
    const length = daysBetween(from, to);
    return { from: addDays(from, -length), to: addDays(from, -1) };
}

const SP_DAY = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" });
export const spDay = (date: Date) => SP_DAY.format(date);

function dayBounds(from: string, to: string): { start: Date; end: Date } {
    // Brasil não tem horário de verão desde 2019: UTC−3 fixo.
    return { start: new Date(`${from}T00:00:00-03:00`), end: new Date(`${addDays(to, 1)}T00:00:00-03:00`) };
}

async function totalRevenueByDay(deps: AdsOverviewDeps, userId: string, from: string, to: string): Promise<Map<string, number>> {
    const { start, end } = dayBounds(from, to);
    const lines = await deps.salesRepository.listOrderLines(userId, start, end);
    const totals = new Map<string, number>();
    for (const line of lines) {
        const day = spDay(line.orderedAt);
        totals.set(day, (totals.get(day) ?? 0) + line.unitPrice * line.quantity);
    }
    return totals;
}

/** Soma o faturamento total só dos dias dados. Se algum deles não tem pedidos importados, o total é desconhecido (null). */
function sumTotalsForDays(totals: Map<string, number>, days: Set<string>): number | null {
    if (days.size === 0) return null;
    let sum = 0;
    for (const day of days) {
        const value = totals.get(day);
        if (value === undefined) return null;
        sum += value;
    }
    return sum;
}

function periodStats(rows: AdsDayRow[], totals: Map<string, number>, from: string, to: string): PeriodStats {
    const inRange = rows.filter((row) => row.day >= from && row.day <= to);
    const stats = windowStats(inRange);
    const totalRevenueCents = sumTotalsForDays(totals, new Set(inRange.map((row) => row.day)));
    return {
        ...stats,
        totalRevenueCents,
        organicRevenueCents: totalRevenueCents !== null && totalRevenueCents >= stats.revenueCents ? totalRevenueCents - stats.revenueCents : null,
        tacos: tacos(stats.investCents, totalRevenueCents),
        partialDays: new Set(inRange.filter((row) => row.isPartial).map((row) => row.day)).size,
    };
}

function monthBlock(rows: AdsDayRow[], totals: Map<string, number>, key: string, lastDay: string) {
    const inMonth = rows.filter((row) => row.day.startsWith(key) && row.day <= lastDay && !row.isPartial);
    const investCents = inMonth.reduce((sum, row) => sum + row.investCents, 0);
    const adsRevenueCents = inMonth.reduce((sum, row) => sum + row.revenueCents, 0);
    const totalRevenueCents = sumTotalsForDays(totals, new Set(inMonth.map((row) => row.day)));
    return { key, investCents, adsRevenueCents, totalRevenueCents, tacos: tacos(investCents, totalRevenueCents) };
}

export const MAX_PERIOD_DAYS = 366;

export async function buildAdsOverview(
    deps: AdsOverviewDeps,
    userId: string,
    options: { from?: string; to?: string; compare?: CompareMode; adjustments?: AdsAdjustment[]; today?: string } = {},
): Promise<AdsOverview> {
    const today = options.today ?? spDay(new Date());
    const empty = (range: AdsOverview["range"] = null): AdsOverview => ({
        empty: true, range, today, lastCompleteDay: null, period: null, compare: null, includesPartial: false,
        series: [], compareSeries: [], account: null, ads: [], plan: [], unmappedAds: [],
    });
    const range = await deps.adsRepository.dailyRange(userId);
    if (!range) return empty();

    // Dia completo mais recente da conta (dia parcial nunca é base de comparação nem de regra).
    const recent = await deps.adsRepository.listDaily(userId, addDays(range.to, -45) < range.from ? range.from : addDays(range.to, -45), range.to);
    const partialRecent = new Set(recent.filter((row) => row.isPartial).map((row) => row.day));
    const lastCompleteDay = [...new Set(recent.map((row) => row.day))].filter((day) => !partialRecent.has(day)).sort().at(-1) ?? null;
    if (!lastCompleteDay) return empty(range);

    // Período pedido (padrão: 7 dias completos até o último dia completo).
    const to = options.to ?? lastCompleteDay;
    const from = options.from ?? addDays(to, -6);
    if (from > to || daysBetween(from, to) > MAX_PERIOD_DAYS) return empty(range);
    const mode = options.compare ?? "previous";
    const cmp = comparePeriod(from, to, mode);

    const monthKey = lastCompleteDay.slice(0, 7);
    const prevMonthKey = addDays(`${monthKey}-01`, -1).slice(0, 7);
    const prevMonthStart = `${prevMonthKey}-01`;
    const last7From = addDays(lastCompleteDay, -6);
    const prev7From = addDays(lastCompleteDay, -13);
    const prev7To = addDays(lastCompleteDay, -7);
    const earliest = [from, cmp?.from ?? from, prevMonthStart, prev7From].sort()[0]!;
    const readFrom = earliest < range.from ? range.from : earliest;
    const readTo = to > range.to ? to : range.to;
    const rows = await deps.adsRepository.listDaily(userId, readFrom, readTo);
    const adjustments = options.adjustments ?? (await deps.adsRepository.listAdjustments(userId));
    const adMap = await deps.adsRepository.getAdMap(userId);
    const totals = await totalRevenueByDay(deps, userId, readFrom, readTo);

    const partialDays = new Set(rows.filter((row) => row.isPartial).map((row) => row.day));
    const buildSeries = (a: string, b: string): DaySeriesPoint[] =>
        eachDay(a, b).map((day) => {
            const dayRows = rows.filter((row) => row.day === day);
            const hasData = dayRows.length > 0;
            const investCents = hasData ? dayRows.reduce((sum, row) => sum + row.investCents, 0) : null;
            const adsRevenueCents = hasData ? dayRows.reduce((sum, row) => sum + row.revenueCents, 0) : null;
            const total = totals.get(day) ?? null;
            return {
                day,
                hasData,
                investCents,
                adsRevenueCents,
                unitsAds: hasData ? dayRows.reduce((sum, row) => sum + row.unitsAds, 0) : null,
                roas: investCents !== null && adsRevenueCents !== null ? roas(investCents, adsRevenueCents) : null,
                acos: investCents !== null && adsRevenueCents !== null ? acos(investCents, adsRevenueCents) : null,
                totalRevenueCents: total,
                organicRevenueCents: total !== null && adsRevenueCents !== null && total >= adsRevenueCents ? total - adsRevenueCents : null,
                tacos: investCents !== null ? tacos(investCents, total) : null,
                partial: partialDays.has(day),
            };
        });

    const inLast7 = (list: AdsDayRow[]) => list.filter((row) => row.day >= last7From && row.day <= lastCompleteDay && !row.isPartial);
    const inPrev7 = (list: AdsDayRow[]) => list.filter((row) => row.day >= prev7From && row.day <= prev7To && !row.isPartial);
    const account = {
        period: periodStats(rows, totals, from, to),
        compare: cmp ? periodStats(rows, totals, cmp.from, cmp.to) : null,
        last7: periodStats(rows.filter((row) => !row.isPartial), totals, last7From, lastCompleteDay),
        prev7: periodStats(rows.filter((row) => !row.isPartial), totals, prev7From, prev7To),
        month: monthBlock(rows, totals, monthKey, lastCompleteDay),
        // Mesmo número de dias do mês anterior: só assim investimento e faturamento são comparáveis.
        prevMonth: monthBlock(rows, totals, prevMonthKey, samePeriodLastDay(prevMonthKey, lastCompleteDay)),
    };
    const prevMonth = account.prevMonth.investCents === 0 ? null : account.prevMonth;

    // Preço médio e margem por anúncio vinculado.
    const stats = await deps.salesRepository.listStats(userId, new Date(Date.now() - 45 * 24 * 60 * 60 * 1000));
    const priceByMlb = new Map(stats.map((row) => [row.mlb, row.averagePrice as number]));

    const adKeys = [
        ...new Set(
            rows
                .filter((row) => (row.day >= from && row.day <= to) || (cmp && row.day >= cmp.from && row.day <= cmp.to) || row.day >= prev7From)
                .map((row) => row.adKey),
        ),
    ].sort();
    const ads: AdSummary[] = [];
    for (const adKey of adKeys) {
        const history = rows.filter((row) => row.adKey === adKey);
        const mlb = adMap.get(adKey) ?? null;
        const latest = history.filter((row) => !row.isPartial).sort((a, b) => a.day.localeCompare(b.day)).at(-1);
        let marginBeforeAds: number | null = null;
        let averagePriceCents: number | null = null;
        if (mlb) {
            averagePriceCents = priceByMlb.get(mlb) ?? null;
            if (averagePriceCents && averagePriceCents > 0) {
                try {
                    const input = await deps.pricingRepository.getComputeInput(userId, mlb);
                    if (input.formulaVersion === "v1") {
                        marginBeforeAds = marginAtPrice(toCents(averagePriceCents), input.productCost, input.parameters);
                    }
                } catch (error) {
                    if (!(error instanceof ProductCostNotFoundError || error instanceof PricingParametersNotFoundError)) throw error;
                }
            }
        }
        const unitProfitCents = marginBeforeAds !== null && averagePriceCents !== null ? Math.round(averagePriceCents * marginBeforeAds) : null;
        const be = breakevenRoas(marginBeforeAds);
        const last7 = windowStats(inLast7(history));
        const prev7 = windowStats(inPrev7(history));
        const period = windowStats(history.filter((row) => row.day >= from && row.day <= to));
        const comparePeriodStats = cmp ? windowStats(history.filter((row) => row.day >= cmp.from && row.day <= cmp.to)) : null;
        const daily: AdDailyPoint[] = eachDay(from, to).map((day) => {
            const row = history.find((entry) => entry.day === day);
            return {
                day,
                investCents: row?.investCents ?? null,
                revenueCents: row?.revenueCents ?? null,
                unitsAds: row?.unitsAds ?? null,
                roas: row ? roas(row.investCents, row.revenueCents) : null,
                acos: row ? acos(row.investCents, row.revenueCents) : null,
                position: row?.position ?? null,
                partial: row?.isPartial ?? false,
            };
        });
        const positioned = history.filter((row) => row.position !== null && !row.isPartial).sort((a, b) => a.day.localeCompare(b.day));
        const lastPos = positioned.at(-1);
        const refPos = positioned.filter((row) => lastPos && row.day <= addDays(lastPos.day, -6)).at(-1);

        // Última mudança registrada que cita este anúncio ou a campanha dele (aproximação por texto).
        const mentions = adjustments
            .filter((adjustment) => adjustment.day && adjustment.day <= lastCompleteDay)
            .filter((adjustment) => {
                const target = (adjustment.target ?? "").toLowerCase();
                return target.includes(adKey.toLowerCase()) || (latest?.campaign ? target.includes(latest.campaign.toLowerCase().slice(0, 18)) : false);
            })
            .map((adjustment) => adjustment.day!)
            .sort();
        const lastChange = mentions.at(-1) ?? null;
        const daysSinceChange = lastChange ? Math.round((Date.parse(lastCompleteDay) - Date.parse(lastChange)) / 86_400_000) : null;

        const lossBeforeAds = marginBeforeAds !== null && marginBeforeAds <= 0;
        const signals = evaluateAd(history, {
            lastCompleteDay,
            accountRoas7d: account.last7.roas,
            breakevenRoas: be,
            lossBeforeAds,
            daysSinceChange,
        });
        ads.push({
            adKey,
            mlb,
            campaign: latest?.campaign ?? null,
            roasTarget: latest?.roasTarget ?? null,
            paused: latest?.paused ?? false,
            keyword: latest?.keyword ?? null,
            period,
            comparePeriod: comparePeriodStats,
            daily,
            last7,
            prev7,
            position: {
                current: lastPos?.position ?? null,
                page: lastPos?.page ?? null,
                delta7: lastPos && refPos && lastPos.position !== null && refPos.position !== null ? lastPos.position - refPos.position : null,
            },
            marginBeforeAds,
            averagePriceCents,
            unitProfitCents,
            breakevenRoas: be,
            breakevenAcos: breakevenAcos(marginBeforeAds),
            profitPeriodAfterAdsCents: profitAfterAds(unitProfitCents, period.unitsAds, period.investCents),
            profit7AfterAdsCents: profitAfterAds(unitProfitCents, last7.unitsAds, last7.investCents),
            daysSinceChange,
            signals,
        });
    }

    return {
        empty: false,
        range,
        today,
        lastCompleteDay,
        period: { from, to, days: daysBetween(from, to) },
        compare: cmp && mode !== "none" ? { ...cmp, mode } : null,
        includesPartial: account.period.partialDays > 0,
        series: buildSeries(from, to),
        compareSeries: cmp ? buildSeries(cmp.from, cmp.to) : [],
        account: { ...account, prevMonth },
        ads,
        plan: buildPlan(ads),
        unmappedAds: ads.filter((ad) => !ad.mlb && ad.last7.investCents > 0).map((ad) => ad.adKey),
    };
}

const brlText = (cents: number) => `R$ ${(cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const num = (value: number) => value.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

/** Plano numerado: do mais grave ao menos grave e, dentro da gravidade, do que mais mexe com dinheiro. O sistema sugere; só a Direção aprova. */
export function buildPlan(ads: AdSummary[]): PlanItem[] {
    const order: Record<AdSignal["severity"], number> = { critical: 0, warning: 1, good: 2, info: 3 };
    const items: Omit<PlanItem, "n">[] = [];
    for (const ad of ads) {
        const locked = ad.signals.some((signal) => signal.code === "learning_lock") && (ad.daysSinceChange ?? 99) < 7;
        const has = (code: AdSignal["code"]) => ad.signals.find((signal) => signal.code === code);
        const investPerDay = Math.round(ad.last7.investCents / 7);

        const lossBefore = has("loss_before_ads");
        if (lossBefore) {
            items.push({
                adKey: ad.adKey, kind: "fix_offer", severity: "critical", locked, change: null, impactPerDayCents: investPerDay,
                title: `${ad.adKey}: pausar o Ads e corrigir preço, frete ou custo`,
                reason: lossBefore.text,
            });
        }
        const below = has("below_breakeven");
        if (below && ad.breakevenRoas !== null) {
            const suggested = Math.ceil(ad.breakevenRoas * 2) / 2 + 0.5;
            const lossPerDay = ad.profit7AfterAdsCents !== null && ad.profit7AfterAdsCents < 0 ? Math.round(-ad.profit7AfterAdsCents / 7) : null;
            items.push({
                adKey: ad.adKey, kind: "raise_target", severity: "critical", locked, impactPerDayCents: lossPerDay,
                change: ad.roasTarget !== null ? { from: `${num(ad.roasTarget)}x`, to: `${num(suggested)}x` } : { from: "sem meta", to: `${num(suggested)}x` },
                title: `${ad.adKey}: ROAS objetivo ${ad.roasTarget !== null ? `${num(ad.roasTarget)}x → ${num(suggested)}x` : `acima de ${num(ad.breakevenRoas)}x`}`,
                reason: below.text,
            });
        }
        const cutAcos = has("cut_acos_35_3d");
        const cutSpend = has("cut_spend_without_sale_7d");
        if (cutAcos || cutSpend) {
            items.push({
                adKey: ad.adKey, kind: "cut", severity: "critical", locked, impactPerDayCents: investPerDay,
                change: { from: `${brlText(investPerDay)}/dia`, to: "reduzir de 10% a 20% (ou pausar)" },
                title: `${ad.adKey}: pausar ou reduzir o orçamento (de 10% a 20% por vez)`,
                reason: (cutSpend ?? cutAcos)!.text,
            });
        }
        const scale = has("scale_candidate");
        if (scale) {
            items.push({
                adKey: ad.adKey, kind: "scale", severity: "good", locked, impactPerDayCents: null,
                change: { from: `${brlText(investPerDay)}/dia`, to: `${brlText(Math.round(investPerDay * 1.2))} a ${brlText(Math.round(investPerDay * 1.3))}/dia` },
                title: `${ad.adKey}: subir o orçamento de 20% a 30%`, reason: scale.text,
            });
        }
        if (has("no_breakeven") && ad.last7.investCents > 0) {
            items.push({
                adKey: ad.adKey, kind: "review_cost", severity: "warning", locked: false, change: null, impactPerDayCents: investPerDay,
                title: `${ad.adKey}: informar custo e imposto${ad.mlb ? "" : " e vincular ao anúncio"}`,
                reason: `${brlText(ad.last7.investCents)} investidos em 7 dias sem saber o lucro.`,
            });
        }
        const dropped = has("position_dropped");
        if (dropped) items.push({ adKey: ad.adKey, kind: "watch", severity: "warning", locked: false, change: null, impactPerDayCents: null, title: `${ad.adKey}: posição caiu, reconferir amanhã`, reason: dropped.text });
    }
    return items
        .sort((a, b) => order[a.severity] - order[b.severity] || (b.impactPerDayCents ?? -1) - (a.impactPerDayCents ?? -1) || a.adKey.localeCompare(b.adKey))
        .map((item, index) => ({ n: index + 1, ...item }));
}
