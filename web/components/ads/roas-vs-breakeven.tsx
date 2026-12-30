import type { AdsAdSummary } from "@/lib/api-client";
import { cn } from "cn";
import { xRoas } from "./format";

/**
 * ROAS de cada anúncio contra o ROAS de equilíbrio (regra 7.3: ROAS alto não é lucro).
 * Barra = ROAS dos últimos 7 dias; risco = equilíbrio. Cor sempre com palavra.
 */
export function RoasVsBreakeven({ ads }: { ads: AdsAdSummary[] }) {
    const rows = ads.filter((ad) => ad.last7.roas !== null).sort((a, b) => b.last7.investCents - a.last7.investCents).slice(0, 12);
    if (rows.length === 0) return null;
    const max = Math.max(...rows.flatMap((ad) => [ad.last7.roas ?? 0, ad.breakevenRoas ?? 0]), 1) * 1.1;
    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="mb-4">
                <h3 className="text-[0.9375rem] font-semibold text-ink">ROAS contra o equilíbrio, por anúncio</h3>
                <p className="text-xs text-ink-2">Últimos 7 dias. A barra precisa passar do risco para o anúncio dar lucro depois do Ads.</p>
            </div>
            <ul className="space-y-3">
                {rows.map((ad) => {
                    const value = ad.last7.roas!;
                    const status = ad.breakevenRoas === null ? "unknown" : value >= ad.breakevenRoas ? "ok" : "loss";
                    return (
                        <li key={ad.adKey} className="grid grid-cols-[minmax(0,11rem)_1fr_minmax(0,9rem)] items-center gap-3 text-xs">
                            <span className="truncate font-medium text-ink" title={ad.adKey}>{ad.adKey}</span>
                            <div className="relative h-5 rounded bg-surface-muted" role="img" aria-label={`${ad.adKey}: ROAS ${xRoas(value)}${ad.breakevenRoas !== null ? `, equilíbrio ${xRoas(ad.breakevenRoas)}` : ", equilíbrio desconhecido"}`}>
                                <div
                                    className={cn("h-full rounded", status === "ok" ? "bg-success" : status === "loss" ? "bg-danger" : "bg-ink-3")}
                                    style={{ width: `${Math.min(100, (value / max) * 100)}%` }}
                                />
                                {ad.breakevenRoas !== null ? (
                                    <span aria-hidden className="absolute top-[-3px] h-[26px] w-0.5 bg-ink" style={{ left: `${Math.min(100, (ad.breakevenRoas / max) * 100)}%` }} />
                                ) : null}
                            </div>
                            <span className="tabular flex flex-col leading-tight text-ink-2">
                                <span className="font-semibold text-ink">{xRoas(value)}</span>
                                <span>
                                    {status === "ok" ? `Lucro · equilíbrio ${xRoas(ad.breakevenRoas)}` : status === "loss" ? `Prejuízo · equilíbrio ${xRoas(ad.breakevenRoas)}` : "Falta custo"}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </section>
    );
}
