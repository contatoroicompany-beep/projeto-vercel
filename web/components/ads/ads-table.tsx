"use client";

import { useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ChevronsUpDown, Download, Search } from "lucide-react";
import type { AdsAdSummary } from "@/lib/api-client";
import { mapAdAction } from "@/app/(app)/ads/actions";
import { Badge } from "@/components/ui/badge";
import { cn } from "cn";
import { brl, pct, signedPct, xRoas } from "./format";
import { relativeChange } from "./metrics";
import { SignalBadge } from "./signal-badge";
import { Sparkline } from "./sparkline";

type SortKey = "adKey" | "invest" | "revenue" | "roas" | "breakeven" | "acos" | "profit" | "position" | "units";
type Filter = "all" | "loss" | "grow" | "nocost" | "paused" | "spending";

const FILTERS: { key: Filter; label: string }[] = [
    { key: "all", label: "Todos" },
    { key: "spending", label: "Com gasto" },
    { key: "loss", label: "Prejuízo" },
    { key: "grow", label: "Podem crescer" },
    { key: "nocost", label: "Sem custo" },
    { key: "paused", label: "Pausados" },
];

const matches = (ad: AdsAdSummary, filter: Filter): boolean => {
    const has = (...codes: string[]) => ad.signals.some((signal) => codes.includes(signal.code));
    switch (filter) {
        case "all": return true;
        case "spending": return ad.period.investCents > 0;
        case "loss": return has("below_breakeven", "loss_before_ads");
        case "grow": return has("scale_candidate");
        case "nocost": return has("no_breakeven");
        case "paused": return ad.paused;
    }
};

const sortValue = (ad: AdsAdSummary, key: SortKey): number | string | null => {
    switch (key) {
        case "adKey": return ad.adKey.toLowerCase();
        case "invest": return ad.period.investCents;
        case "revenue": return ad.period.revenueCents;
        case "roas": return ad.period.roas;
        case "breakeven": return ad.breakevenRoas;
        case "acos": return ad.period.acos;
        case "profit": return ad.profitPeriodAfterAdsCents;
        case "position": return ad.position.current;
        case "units": return ad.period.unitsAds;
    }
};

function MapCell({ ad }: { ad: AdsAdSummary }) {
    const [value, setValue] = useState(ad.mlb ?? "");
    const [state, setState] = useState<"idle" | "saved" | "error">("idle");
    const [pending, start] = useTransition();
    const save = () => {
        const mlb = value.trim().toUpperCase();
        if ((mlb || null) === ad.mlb) return;
        if (mlb && !/^MLB\d+$/.test(mlb)) return setState("error");
        start(async () => setState((await mapAdAction(ad.adKey, mlb || null)) === "ok" ? "saved" : "error"));
    };
    return (
        <div className="flex items-center gap-1.5">
            <input
                value={value}
                onChange={(event) => { setValue(event.target.value); setState("idle"); }}
                onBlur={save}
                onKeyDown={(event) => event.key === "Enter" && event.currentTarget.blur()}
                placeholder="MLB…"
                aria-label={`Código do anúncio ${ad.adKey} no Mercado Livre`}
                disabled={pending}
                className="h-7 w-24 rounded-md border border-line-strong bg-surface px-2 text-xs text-ink outline-none focus-visible:border-brand-blue"
            />
            {state === "saved" ? <span className="text-xs text-success">salvo</span> : null}
            {state === "error" ? <span className="text-xs text-danger">inválido</span> : null}
        </div>
    );
}

function Cell({ value, base, better, children }: { value: number | null; base: number | null; better: "up" | "down"; children: React.ReactNode }) {
    const change = relativeChange(value, base);
    const good = change === null || Math.abs(change) < 0.005 ? null : better === "up" ? change > 0 : change < 0;
    return (
        <td className="tabular whitespace-nowrap px-2 py-2.5 text-right align-top">
            <span className="block">{children}</span>
            {change !== null ? <span className={cn("block text-[0.6875rem]", good === null ? "text-ink-3" : good ? "text-success" : "text-danger")}>{signedPct(change)}</span> : null}
        </td>
    );
}

function csvEscape(value: string | number | null): string {
    if (value === null) return "";
    const text = String(value);
    return /[;"\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function exportCsv(rows: AdsAdSummary[]) {
    const money = (cents: number | null) => (cents === null ? null : (cents / 100).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const num = (value: number | null) => (value === null ? null : value.toLocaleString("pt-BR", { maximumFractionDigits: 2 }));
    const header = ["Anúncio", "Campanha", "Investimento", "Receita do Ads", "Vendas", "ROAS", "ROAS de equilíbrio", "ACOS", "Lucro depois do Ads", "Posição", "Código ML", "Sinais"];
    const lines = rows.map((ad) =>
        [ad.adKey, ad.campaign, money(ad.period.investCents), money(ad.period.revenueCents), ad.period.unitsAds, num(ad.period.roas), num(ad.breakevenRoas), ad.period.acos === null ? null : pct(ad.period.acos), money(ad.profitPeriodAfterAdsCents), ad.position.current, ad.mlb, ad.signals.map((s) => s.text).join(" | ")]
            .map(csvEscape)
            .join(";"),
    );
    const blob = new Blob([`\uFEFF${[header.join(";"), ...lines].join("\n")}`], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "anuncios-mercado-ads.csv";
    link.click();
    URL.revokeObjectURL(url);
}

export function AdsTable({ ads, onOpen, compareLabel }: { ads: AdsAdSummary[]; onOpen: (adKey: string) => void; compareLabel: string | null }) {
    const [sort, setSort] = useState<{ key: SortKey; dir: "asc" | "desc" }>({ key: "invest", dir: "desc" });
    const [filter, setFilter] = useState<Filter>("spending");
    const [query, setQuery] = useState("");

    const rows = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const filtered = ads.filter((ad) => matches(ad, filter) && (!needle || ad.adKey.toLowerCase().includes(needle) || (ad.campaign ?? "").toLowerCase().includes(needle)));
        return [...filtered].sort((a, b) => {
            const x = sortValue(a, sort.key);
            const y = sortValue(b, sort.key);
            // Valor desconhecido (null) vai sempre para o fim, em qualquer direção.
            if (x === null && y === null) return 0;
            if (x === null) return 1;
            if (y === null) return -1;
            const result = typeof x === "string" ? x.localeCompare(y as string) : (x as number) - (y as number);
            return sort.dir === "asc" ? result : -result;
        });
    }, [ads, filter, query, sort]);

    const header = (key: SortKey, label: string, align: "left" | "right" = "right") => {
        const active = sort.key === key;
        const Icon = !active ? ChevronsUpDown : sort.dir === "asc" ? ArrowUp : ArrowDown;
        return (
            <th scope="col" aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : "none"} className={cn("px-2 py-2.5 text-xs font-medium text-ink-2", align === "right" ? "text-right" : "text-left")}>
                <button type="button" onClick={() => setSort({ key, dir: active && sort.dir === "desc" ? "asc" : "desc" })} className={cn("inline-flex items-center gap-1 whitespace-nowrap hover:text-ink", active && "text-ink")}>
                    {label}
                    <Icon aria-hidden className="size-3" />
                </button>
            </th>
        );
    };

    return (
        <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
                <div role="group" aria-label="Filtro" className="flex flex-wrap gap-1">
                    {FILTERS.map((item) => (
                        <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)} className={cn("rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors", filter === item.key ? "border-brand-blue bg-brand-blue text-white" : "border-line text-ink-2 hover:bg-surface-muted")}>
                            {item.label}
                            <span className="tabular ml-1 opacity-70">{ads.filter((ad) => matches(ad, item.key)).length}</span>
                        </button>
                    ))}
                </div>
                <label className="relative ml-auto">
                    <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-ink-3" />
                    <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar anúncio ou campanha" aria-label="Buscar anúncio ou campanha" className="h-8 w-56 rounded-lg border border-line-strong bg-surface pr-2 pl-8 text-sm text-ink outline-none focus-visible:border-brand-blue" />
                </label>
                <button type="button" onClick={() => exportCsv(rows)} disabled={rows.length === 0} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line-strong px-3 text-xs font-medium text-ink hover:bg-surface-muted disabled:opacity-50">
                    <Download aria-hidden className="size-3.5" /> Exportar CSV
                </button>
            </div>
            <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                        <caption className="sr-only">Anúncios do período, ordenáveis por coluna. Clique em um anúncio para abrir o detalhe.</caption>
                        <thead className="bg-surface-muted">
                            <tr className="border-b border-line">
                                {header("adKey", "Anúncio", "left")}
                                {header("invest", "Investimento")}
                                {header("revenue", "Receita Ads")}
                                {header("roas", "ROAS")}
                                {header("breakeven", "Equilíbrio")}
                                {header("acos", "ACOS")}
                                {header("profit", "Lucro")}
                                {header("position", "Posição", "left")}
                                <th scope="col" className="px-2 py-2.5 text-left text-xs font-medium text-ink-2">Tendência</th>
                                <th scope="col" className="px-2 py-2.5 text-left text-xs font-medium text-ink-2">Sinais (7 dias)</th>
                                <th scope="col" className="px-2 py-2.5 text-left text-xs font-medium text-ink-2">Código no ML</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-line">
                            {rows.map((ad) => (
                                <tr key={ad.adKey} className="transition-colors hover:bg-surface-muted/60">
                                    <td className="min-w-40 max-w-52 px-2 py-2.5 align-top">
                                        <button type="button" onClick={() => onOpen(ad.adKey)} className="block max-w-full text-left font-medium text-brand-blue hover:underline focus-visible:underline focus-visible:outline-none">
                                            <span className="block truncate">{ad.adKey}</span>
                                        </button>
                                        <span className="block truncate text-xs text-ink-2" title={ad.campaign ?? ""}>{ad.campaign ?? "sem campanha"}</span>
                                        {ad.paused ? <Badge className="mt-1">pausado</Badge> : null}
                                    </td>
                                    <Cell value={ad.period.investCents} base={ad.comparePeriod?.investCents ?? null} better="down">{brl(ad.period.investCents)}</Cell>
                                    <Cell value={ad.period.revenueCents} base={ad.comparePeriod?.revenueCents ?? null} better="up">{brl(ad.period.revenueCents)}</Cell>
                                    <Cell value={ad.period.roas} base={ad.comparePeriod?.roas ?? null} better="up"><strong className="font-semibold">{xRoas(ad.period.roas)}</strong></Cell>
                                    <td className="tabular whitespace-nowrap px-2 py-2.5 text-right align-top text-ink-2">{ad.breakevenRoas === null ? <span className="text-xs">falta custo</span> : xRoas(ad.breakevenRoas)}</td>
                                    <Cell value={ad.period.acos} base={ad.comparePeriod?.acos ?? null} better="down">{pct(ad.period.acos)}</Cell>
                                    <td className="tabular whitespace-nowrap px-2 py-2.5 text-right align-top">{ad.profitPeriodAfterAdsCents === null ? "—" : <span className={ad.profitPeriodAfterAdsCents < 0 ? "text-danger" : "text-ink"}>{brl(ad.profitPeriodAfterAdsCents)}</span>}</td>
                                    <td className="whitespace-nowrap px-2 py-2.5 align-top">
                                        {ad.position.current === null ? (
                                            <span className="text-xs text-ink-3">sem registro</span>
                                        ) : (
                                            <span className="tabular">
                                                {ad.position.current}º{ad.position.page ? ` (pág. ${ad.position.page})` : ""}
                                                {ad.position.delta7 ? (
                                                    <span className={cn("ml-1 inline-flex items-center text-xs", ad.position.delta7 < 0 ? "text-success" : "text-danger")}>
                                                        {ad.position.delta7 < 0 ? <ArrowUp aria-hidden className="size-3" /> : <ArrowDown aria-hidden className="size-3" />}
                                                        {Math.abs(ad.position.delta7)}
                                                        <span className="sr-only">{ad.position.delta7 < 0 ? " lugares melhor em 7 dias" : " lugares pior em 7 dias"}</span>
                                                    </span>
                                                ) : null}
                                            </span>
                                        )}
                                    </td>
                                    <td className="px-2 py-2.5 align-top"><Sparkline values={ad.daily.map((point) => point.roas)} color="#f47230" width={80} height={24} /></td>
                                    <td className="px-2 py-2.5 align-top">
                                        <div className="flex max-w-56 flex-wrap gap-1">
                                            {ad.signals.length === 0 ? <span className="text-xs text-ink-3">sem alerta</span> : ad.signals.map((signal) => <SignalBadge key={signal.code} signal={signal} />)}
                                        </div>
                                    </td>
                                    <td className="px-2 py-2.5 align-top"><MapCell ad={ad} /></td>
                                </tr>
                            ))}
                            {rows.length === 0 ? (
                                <tr><td colSpan={11} className="px-4 py-10 text-center text-sm text-ink-2">Nenhum anúncio neste filtro. Tente &ldquo;Todos&rdquo; ou mude o período.</td></tr>
                            ) : null}
                        </tbody>
                    </table>
                </div>
            </div>
            <p className="text-xs text-ink-3">
                {rows.length} de {ads.length} anúncios. Investimento, receita, ROAS, ACOS e lucro são do período escolhido{compareLabel ? `; a variação em verde ou vermelho compara com ${compareLabel}` : ""}. Equilíbrio, posição e sinais usam os últimos 7 dias completos.
            </p>
        </div>
    );
}
