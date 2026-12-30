"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, GitCompareArrows, Loader2 } from "lucide-react";
import { COMPARE_OPTIONS, MAX_PERIOD_DAYS, PRESETS, daysBetween, periodLabel, periodQuery, resolvePreset, todayInSaoPaulo, type CompareMode, type ParsedPeriod } from "@/lib/ads/periods";
import { isRealDay } from "@/lib/ads/parse-planilha";
import { cn } from "cn";

/**
 * Seletor global de período: vale para o placar, os gráficos e a tabela. O período vai na URL
 * (dá para salvar e compartilhar) e a tela troca sem recarregar tudo.
 */
export function PeriodBar({
    period,
    tab,
    compareLabel,
    includesPartial,
    dataThrough,
}: {
    period: ParsedPeriod;
    tab: string;
    compareLabel: string | null;
    includesPartial: boolean;
    dataThrough: string | null;
}) {
    const router = useRouter();
    const [pending, start] = useTransition();
    const [custom, setCustom] = useState({ from: period.from, to: period.to });
    const [error, setError] = useState<string | null>(null);

    const go = (next: ParsedPeriod) =>
        start(() => router.push(`/ads?${periodQuery(next, { tab })}`, { scroll: false }));

    const applyCustom = () => {
        if (!isRealDay(custom.from) || !isRealDay(custom.to)) return setError("Escolha duas datas válidas.");
        if (custom.from > custom.to) return setError("A data inicial precisa ser anterior à final.");
        if (daysBetween(custom.from, custom.to) > MAX_PERIOD_DAYS) return setError(`O período vai até ${MAX_PERIOD_DAYS} dias.`);
        setError(null);
        go({ preset: "custom", from: custom.from, to: custom.to, compare: period.compare });
    };

    return (
        <section aria-label="Período e comparação" className="mb-6 rounded-xl border border-line bg-surface p-4 shadow-card">
            <div className="flex flex-wrap items-center gap-2">
                <CalendarRange aria-hidden className="size-4 text-ink-3" />
                <div role="group" aria-label="Período" className="flex flex-wrap gap-1">
                    {PRESETS.map((item) => (
                        <button
                            key={item.key}
                            type="button"
                            aria-pressed={period.preset === item.key}
                            disabled={pending}
                            onClick={() => go({ ...period, preset: item.key, ...resolvePreset(item.key, todayInSaoPaulo()) })}
                            className={cn(
                                "rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors disabled:opacity-60",
                                period.preset === item.key ? "border-brand-blue bg-brand-blue text-white" : "border-line bg-surface text-ink-2 hover:bg-surface-muted",
                            )}
                        >
                            {item.label}
                        </button>
                    ))}
                </div>
                <div className="ml-auto flex items-center gap-2 text-xs text-ink-2" aria-live="polite">
                    {pending ? (
                        <span className="inline-flex items-center gap-1.5"><Loader2 aria-hidden className="size-3.5 animate-spin" /> Atualizando…</span>
                    ) : (
                        <span className="tabular">
                            <strong className="text-ink">{periodLabel(period.from, period.to)}</strong> · {daysBetween(period.from, period.to)} dia(s)
                        </span>
                    )}
                </div>
            </div>
            <div className="mt-3 flex flex-wrap items-end gap-x-4 gap-y-2 border-t border-line pt-3">
                <fieldset className="flex flex-wrap items-end gap-2">
                    <legend className="sr-only">Datas à escolha</legend>
                    <label className="text-xs text-ink-2">
                        De
                        <input type="date" value={custom.from} max={dataThrough ?? undefined} onChange={(event) => setCustom({ ...custom, from: event.target.value })} className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink" />
                    </label>
                    <label className="text-xs text-ink-2">
                        Até
                        <input type="date" value={custom.to} onChange={(event) => setCustom({ ...custom, to: event.target.value })} className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink" />
                    </label>
                    <button type="button" onClick={applyCustom} disabled={pending} className={cn("h-9 rounded-lg border px-3 text-sm font-medium transition-colors disabled:opacity-60", period.preset === "custom" ? "border-brand-blue bg-brand-blue text-white" : "border-line-strong text-ink hover:bg-surface-muted")}>
                        Aplicar datas
                    </button>
                </fieldset>
                <label className="text-xs text-ink-2">
                    <span className="flex items-center gap-1"><GitCompareArrows aria-hidden className="size-3.5" /> Comparar com</span>
                    <select
                        value={period.compare}
                        disabled={pending}
                        onChange={(event) => go({ ...period, compare: event.target.value as CompareMode })}
                        className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink"
                    >
                        {COMPARE_OPTIONS.map((option) => (
                            <option key={option.key} value={option.key}>{option.label}</option>
                        ))}
                    </select>
                </label>
                <p className="ml-auto text-xs text-ink-2">
                    {compareLabel ? <>Comparando com <strong className="text-ink">{compareLabel}</strong>.</> : "Sem comparação."}
                    {includesPartial ? <span className="ml-2 rounded bg-warning-soft px-1.5 py-0.5 font-medium text-warning">inclui dia parcial</span> : null}
                    {dataThrough ? <span className="ml-2 text-ink-3">Dados importados até {periodLabel(dataThrough, dataThrough)}.</span> : null}
                </p>
            </div>
            {error ? <p role="alert" className="mt-2 text-sm text-danger">{error}</p> : null}
        </section>
    );
}
