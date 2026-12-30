"use client";

import { CartesianGrid, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis, Cell } from "recharts";
import type { AdsAdSummary } from "@/lib/api-client";
import { brl, xRoas } from "./format";
import { axisLabel } from "./metrics";

const OK = "#16875a";
const LOSS = "#c93636";

interface Dot {
    adKey: string;
    invest: number;
    ratio: number;
    revenue: number;
    roas: number;
    breakeven: number;
    above: boolean;
}

/**
 * Mapa de eficiência: cada bolha é um anúncio. Para a direita, mais dinheiro investido; para cima,
 * quantas vezes o ROAS supera o equilíbrio dele. Acima da linha 1,0x dá lucro depois do Ads; abaixo, prejuízo.
 */
export function AdsEfficiencyMap({ ads }: { ads: AdsAdSummary[] }) {
    const dots: Dot[] = ads
        .filter((ad) => ad.period.investCents > 0 && ad.period.roas !== null && ad.breakevenRoas !== null)
        .map((ad) => ({
            adKey: ad.adKey,
            invest: ad.period.investCents,
            ratio: ad.period.roas! / ad.breakevenRoas!,
            revenue: ad.period.revenueCents,
            roas: ad.period.roas!,
            breakeven: ad.breakevenRoas!,
            above: ad.period.roas! >= ad.breakevenRoas!,
        }));
    const spending = ads.filter((ad) => ad.period.investCents > 0 && ad.breakevenRoas === null);
    // Margem conhecida e ≤ 0 é outra coisa que "falta custo": o anúncio já perde dinheiro em cada venda.
    const losing = spending.filter((ad) => ad.signals.some((signal) => signal.code === "loss_before_ads"));
    const unknown = spending.filter((ad) => !losing.includes(ad));
    if (dots.length === 0 && spending.length === 0) return null;
    const maxRatio = Math.max(2, ...dots.map((dot) => dot.ratio)) * 1.1;

    return (
        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">Mapa de eficiência dos anúncios</h3>
                    <p className="text-xs text-ink-2">Quanto cada anúncio investe × quantas vezes o ROAS supera o equilíbrio. Tamanho da bolha = receita do Ads.</p>
                </div>
                <div className="flex gap-3 text-xs text-ink-2">
                    <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: OK }} />Lucro depois do Ads</span>
                    <span className="inline-flex items-center gap-1.5"><span aria-hidden className="inline-block size-2.5 rounded-full" style={{ background: LOSS }} />Prejuízo</span>
                </div>
            </div>
            {dots.length > 0 ? (
                <div className="h-80">
                    <ResponsiveContainer width="100%" height="100%">
                        <ScatterChart margin={{ top: 10, right: 24, bottom: 8, left: 0 }}>
                            <CartesianGrid stroke="#e6e8ec" />
                            <XAxis type="number" dataKey="invest" name="Investimento" tickFormatter={(v: number) => axisLabel("money", v)} tick={{ fill: "#8a909c", fontSize: 11 }} tickLine={false} />
                            <YAxis type="number" dataKey="ratio" name="ROAS ÷ equilíbrio" domain={[0, Math.ceil(maxRatio * 2) / 2]} tickCount={5} tickFormatter={(v: number) => `${v.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`} tick={{ fill: "#8a909c", fontSize: 11 }} tickLine={false} width={44} />
                            <ZAxis type="number" dataKey="revenue" range={[90, 520]} />
                            <ReferenceLine y={1} stroke="#16191f" strokeDasharray="4 4" label={{ value: "Equilíbrio (1,0x)", position: "insideTopRight", fill: "#5b6270", fontSize: 11 }} />
                            <Tooltip
                                cursor={{ strokeDasharray: "3 3" }}
                                content={({ active, payload }) => {
                                    if (!active || !payload?.length) return null;
                                    const dot = payload[0]!.payload as Dot;
                                    return (
                                        <div className="rounded-lg border border-line bg-surface px-3 py-2 text-xs shadow-raised">
                                            <p className="mb-1 font-semibold text-ink">{dot.adKey}</p>
                                            <p className="text-ink-2">Investimento: <span className="tabular font-medium text-ink">{brl(dot.invest)}</span></p>
                                            <p className="text-ink-2">Receita do Ads: <span className="tabular font-medium text-ink">{brl(dot.revenue)}</span></p>
                                            <p className="text-ink-2">ROAS: <span className="tabular font-medium text-ink">{xRoas(dot.roas)}</span> · equilíbrio {xRoas(dot.breakeven)}</p>
                                            <p className={dot.above ? "font-medium text-success" : "font-medium text-danger"}>{dot.above ? "Lucro depois do Ads" : "Prejuízo depois do Ads"}</p>
                                        </div>
                                    );
                                }}
                            />
                            <Scatter data={dots} isAnimationActive={false}>
                                {dots.map((dot) => (
                                    <Cell key={dot.adKey} fill={dot.above ? OK : LOSS} fillOpacity={0.55} stroke={dot.above ? OK : LOSS} strokeWidth={2} />
                                ))}
                            </Scatter>
                        </ScatterChart>
                    </ResponsiveContainer>
                </div>
            ) : (
                <p className="rounded-lg bg-surface-muted px-4 py-6 text-sm text-ink-2">Nenhum anúncio com custo e imposto preenchidos neste período. Vincule os anúncios ao código do Mercado Livre e informe o custo para ver o mapa.</p>
            )}
            {losing.length > 0 ? (
                <p className="mt-3 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">
                    Já perdem dinheiro em cada venda, antes do Ads (margem zero ou negativa): {losing.map((ad) => ad.adKey).join(", ")}. Não entram no mapa: corrija preço, frete ou custo.
                </p>
            ) : null}
            {unknown.length > 0 ? (
                <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                    Fora do mapa por falta de custo, imposto ou vínculo: {unknown.map((ad) => ad.adKey).join(", ")}.
                </p>
            ) : null}
        </section>
    );
}
