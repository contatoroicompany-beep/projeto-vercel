import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import type { AdsOverview } from "@/lib/api-client";
import { cn } from "cn";
import { brl, deltaFraction, monthName, pct, xRoas } from "./format";

type Direction = "up_is_good" | "down_is_good";

function Delta({ value, direction, label }: { value: number | null; direction: Direction; label: string }) {
    if (value === null) return <span className="text-xs text-ink-3">sem base para comparar</span>;
    const up = value > 0.0005;
    const flat = Math.abs(value) <= 0.0005;
    const good = flat ? null : direction === "up_is_good" ? up : !up;
    const Icon = flat ? Minus : up ? ArrowUpRight : ArrowDownRight;
    return (
        <span className={cn("inline-flex items-center gap-1 text-xs font-medium", good === null ? "text-ink-2" : good ? "text-success" : "text-danger")}>
            <Icon aria-hidden className="size-3.5" />
            {up ? "+" : ""}
            {(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% {label}
            <span className="sr-only">{flat ? "estável" : good ? "melhor" : "pior"}</span>
        </span>
    );
}

function Kpi({ label, value, sub, delta }: { label: string; value: string; sub?: string; delta?: React.ReactNode }) {
    return (
        <div className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</p>
            <p className="tabular mt-2 text-[1.75rem] leading-none font-semibold tracking-tight text-ink">{value}</p>
            <div className="mt-2 flex flex-col gap-0.5">
                {delta}
                {sub ? <span className="text-xs text-ink-2">{sub}</span> : null}
            </div>
        </div>
    );
}

/** Placar da conta: o que importa em uma olhada. Cada número diz o período e contra o quê compara. */
export function AdsKpis({ overview }: { overview: AdsOverview }) {
    const account = overview.account;
    if (!account) return null;
    const { last7, prev7, month, prevMonth } = account;
    const known = overview.ads.filter((ad) => ad.profit7AfterAdsCents !== null);
    const profitKnown = known.reduce((sum, ad) => sum + (ad.profit7AfterAdsCents ?? 0), 0);
    const withSpend = overview.ads.filter((ad) => ad.last7.investCents > 0).length;
    const critical = overview.ads.filter((ad) => ad.signals.some((signal) => signal.severity === "critical")).length;
    const window = "7 dias";
    return (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6">
            <Kpi
                label={`Investimento (${window})`}
                value={brl(last7.investCents)}
                delta={<Delta value={deltaFraction(last7.investCents, prev7.investCents)} direction="down_is_good" label="vs. 7 dias antes" />}
                sub={`${monthName(month.key)}: ${brl(month.investCents)}`}
            />
            <Kpi
                label={`Faturamento total (${window})`}
                value={brl(last7.totalRevenueCents)}
                delta={<Delta value={deltaFraction(last7.totalRevenueCents, prev7.totalRevenueCents)} direction="up_is_good" label="vs. 7 dias antes" />}
                sub={last7.totalRevenueCents === null ? "pedidos desses dias ainda não importados" : "Ads + orgânico, bruto dos pedidos"}
            />
            <Kpi
                label="TACOS (métrica-norte)"
                value={pct(last7.tacos)}
                delta={<Delta value={deltaFraction(last7.tacos, prev7.tacos)} direction="down_is_good" label="vs. 7 dias antes" />}
                sub={`Mês: ${pct(month.tacos)}${prevMonth ? ` · mesmo período do mês anterior: ${pct(prevMonth.tacos)}` : ""}`}
            />
            <Kpi
                label={`ROAS (${window})`}
                value={xRoas(last7.roas)}
                delta={<Delta value={deltaFraction(last7.roas, prev7.roas)} direction="up_is_good" label="vs. 7 dias antes" />}
                sub={`ACOS ${pct(last7.acos)} · ${last7.unitsAds} vendas pelo Ads`}
            />
            <Kpi
                label="Lucro depois do Ads"
                value={known.length > 0 ? brl(profitKnown) : "—"}
                sub={
                    known.length > 0
                        ? `${known.length} de ${withSpend} anúncios com custo e imposto (${window})`
                        : "falta custo, imposto ou vínculo com o anúncio"
                }
            />
            <Kpi label="Pedem atenção" value={String(critical)} sub={critical === 0 ? "nenhum anúncio com prejuízo ou corte pendente" : "anúncios com sinal crítico — veja o plano"} />
        </div>
    );
}
