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

export interface DaySeriesPoint {
    day: string;
    investCents: number;
    adsRevenueCents: number;
    unitsAds: number;
    roas: number | null;
    acos: number | null;
    /** Faturamento total dos pedidos do dia (null = pedidos desse dia ainda não importados). */
    totalRevenueCents: number | null;
    /** Total − Ads. null quando o total não existe ou é menor que a receita atribuída (atribuição inclui outros itens). */
    organicRevenueCents: number | null;
    tacos: number | null;
    partial: boolean;
}

export interface AdSummary {
    adKey: string;
    mlb: string | null;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    last7: WindowStats;
    prev7: WindowStats;
    position: { current: number | null; page: number | null; delta7: number | null };
    /** Margem antes do Ads (fração do preço) e o que depende dela. null = falta custo, imposto ou vínculo. */
    marginBeforeAds: number | null;
    averagePriceCents: number | null;
    unitProfitCents: number | null;
    breakevenRoas: number | null;
    breakevenAcos: number | null;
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
    range: { from: string; to: string } | null;
    lastCompleteDay: string | null;
    series: DaySeriesPoint[];
    account: {
        last7: WindowStats & { tacos: number | null; totalRevenueCents: number | null };
        prev7: WindowStats & { tacos: number | null; totalRevenueCents: number | null };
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

function monthBlock(rows: AdsDayRow[], totals: Map<string, number>, key: string, lastDay: string) {
    const inMonth = rows.filter((row) => row.day.startsWith(key) && row.day <= lastDay && !row.isPartial);
    const investCents = inMonth.reduce((sum, row) => sum + row.investCents, 0);
    const adsRevenueCents = inMonth.reduce((sum, row) => sum + row.revenueCents, 0);
    const days = new Set(inMonth.map((row) => row.day));
    // Só soma o total dos dias que têm Ads: o TACOS compara o mesmo período dos dois lados.
    let total = 0;
    let missing = false;
    for (const day of days) {
        const value = totals.get(day);
        if (value === undefined) missing = true;
        else total += value;
    }
    const totalRevenueCents = days.size > 0 && !missing ? total : null;
    return { key, investCents, adsRevenueCents, totalRevenueCents, tacos: tacos(investCents, totalRevenueCents) };
}

export async function buildAdsOverview(
    deps: AdsOverviewDeps,
    userId: string,
    options: { from?: string; to?: string; adjustments?: AdsAdjustment[] } = {},
): Promise<AdsOverview> {
    const range = await deps.adsRepository.dailyRange(userId);
    if (!range) {
        return { empty: true, range: null, lastCompleteDay: null, series: [], account: null, ads: [], plan: [], unmappedAds: [] };
    }
    const to = options.to ?? range.to;
    const from = options.from ?? (range.from > addDays(to, -59) ? range.from : addDays(to, -59));
    // Sempre lê o mês anterior inteiro, para o comparativo mensal.
    const monthKey = to.slice(0, 7);
    const prevMonthKey = addDays(`${monthKey}-01`, -1).slice(0, 7);
    const prevMonthStart = `${prevMonthKey}-01`;
    const wanted = from < prevMonthStart ? from : prevMonthStart;
    const readFrom = wanted < range.from ? range.from : wanted;
    const rows = await deps.adsRepository.listDaily(userId, readFrom, to);
    const adjustments = options.adjustments ?? (await deps.adsRepository.listAdjustments(userId));
    const adMap = await deps.adsRepository.getAdMap(userId);
    const totals = await totalRevenueByDay(deps, userId, readFrom, to);

    const partialDays = new Set(rows.filter((row) => row.isPartial).map((row) => row.day));
    const days = [...new Set(rows.map((row) => row.day))].sort();
    const completeDays = days.filter((day) => !partialDays.has(day));
    const lastCompleteDay = completeDays.at(-1) ?? null;
    if (!lastCompleteDay) {
        return { empty: true, range, lastCompleteDay: null, series: [], account: null, ads: [], plan: [], unmappedAds: [] };
    }

    // Série diária da conta (todos os dias do período pedido).
    const series: DaySeriesPoint[] = days
        .filter((day) => day >= from)
        .map((day) => {
            const dayRows = rows.filter((row) => row.day === day);
            const investCents = dayRows.reduce((sum, row) => sum + row.investCents, 0);
            const adsRevenueCents = dayRows.reduce((sum, row) => sum + row.revenueCents, 0);
            const total = totals.get(day) ?? null;
            return {
                day,
                investCents,
                adsRevenueCents,
                unitsAds: dayRows.reduce((sum, row) => sum + row.unitsAds, 0),
                roas: roas(investCents, adsRevenueCents),
                acos: acos(investCents, adsRevenueCents),
                totalRevenueCents: total,
                organicRevenueCents: total !== null && total >= adsRevenueCents ? total - adsRevenueCents : null,
                tacos: tacos(investCents, total),
                partial: partialDays.has(day),
            };
        });

    const last7From = addDays(lastCompleteDay, -6);
    const prev7From = addDays(lastCompleteDay, -13);
    const prev7To = addDays(lastCompleteDay, -7);
    const inWindow = (list: AdsDayRow[], a: string, b: string) => list.filter((row) => row.day >= a && row.day <= b && !row.isPartial);
    const accountWindow = (a: string, b: string) => {
        const windowRows = inWindow(rows, a, b);
        const stats = windowStats(windowRows);
        // O TACOS compara o mesmo conjunto de dias dos dois lados: só os dias que têm Ads importado.
        const totalRevenueCents = sumTotalsForDays(totals, new Set(windowRows.map((row) => row.day)));
        return { ...stats, totalRevenueCents, tacos: tacos(stats.investCents, totalRevenueCents) };
    };
    const account = {
        last7: accountWindow(last7From, lastCompleteDay),
        prev7: accountWindow(prev7From, prev7To),
        month: monthBlock(rows, totals, monthKey, lastCompleteDay),
        // Mesmo número de dias do mês anterior: só assim investimento e faturamento são comparáveis.
        prevMonth: monthBlock(rows, totals, prevMonthKey, samePeriodLastDay(prevMonthKey, lastCompleteDay)),
    };
    if (account.prevMonth && account.prevMonth.investCents === 0) (account as { prevMonth: unknown }).prevMonth = null;

    // Preço médio e margem por anúncio vinculado.
    const stats = await deps.salesRepository.listStats(userId, new Date(Date.now() - 45 * 24 * 60 * 60 * 1000));
    const priceByMlb = new Map(stats.map((row) => [row.mlb, row.averagePrice as number]));

    const adKeys = [...new Set(rows.filter((row) => row.day >= addDays(lastCompleteDay, -13)).map((row) => row.adKey))].sort();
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
        const last7 = windowStats(inWindow(history, last7From, lastCompleteDay));
        const prev7 = windowStats(inWindow(history, prev7From, prev7To));
        const positioned = history.filter((row) => row.position !== null && !row.isPartial).sort((a, b) => a.day.localeCompare(b.day));
        const lastPos = positioned.at(-1);
        const refPos = positioned.filter((row) => lastPos && row.day <= addDays(lastPos.day, -6)).at(-1);

        // Última mudança registrada que cita este anúncio ou "conta toda" (aproximação por texto).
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
            profit7AfterAdsCents: profitAfterAds(unitProfitCents, last7.unitsAds, last7.investCents),
            daysSinceChange,
            signals,
        });
    }

    return {
        empty: false,
        range: { from, to },
        lastCompleteDay,
        series,
        account,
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
