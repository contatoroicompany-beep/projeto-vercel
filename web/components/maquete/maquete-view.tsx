"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRef, useState } from "react";
import { Camera, Pause, Play, RotateCcw, X } from "lucide-react";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import type { Overview, OverviewListing } from "@/lib/api-client";
import { formatBrl, formatPct } from "@/lib/format";
import { TONE_COLORS, TONE_LABELS, marginTone, type MarginTone } from "@/lib/maquete";
import { Button, buttonVariants } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { OperationCards } from "./operation-cards";

// three.js needs the browser: the scene is never rendered on the server.
const Scene = dynamic(() => import("./scene"), {
    ssr: false,
    loading: () => <Skeleton className="h-full w-full rounded-none" />,
});

function Kpi({ label, value, hint }: { label: string; value: string; hint?: string }) {
    return (
        <div className="rounded-xl border border-line bg-surface/90 px-4 py-3 shadow-card backdrop-blur">
            <p className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</p>
            <p className="tabular mt-0.5 text-lg font-semibold text-ink">{value}</p>
            {hint ? <p className="text-xs text-ink-2">{hint}</p> : null}
        </div>
    );
}

function ListingPanel({ listing, onClose }: { listing: OverviewListing; onClose: () => void }) {
    const tone = marginTone(listing);
    return (
        <div className="absolute top-4 right-4 z-10 w-80 max-w-[calc(100%-2rem)] rounded-xl border border-line bg-surface/95 p-4 shadow-raised backdrop-blur">
            <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                    <p className="line-clamp-2 text-sm font-semibold text-ink">{listing.title ?? listing.mlb}</p>
                    <p className="font-mono text-xs text-ink-3">
                        {listing.mlb}
                        {listing.sku ? ` · ${listing.sku}` : ""}
                    </p>
                </div>
                <button type="button" aria-label="Fechar" onClick={onClose} className="rounded p-0.5 text-ink-3 hover:text-ink">
                    <X aria-hidden className="size-4" />
                </button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
                <dt className="text-ink-2">Faturamento</dt>
                <dd className="tabular text-right font-medium text-ink">{formatBrl(listing.revenue)}</dd>
                <dt className="text-ink-2">Lucro</dt>
                <dd className={`tabular text-right font-medium ${listing.profit < 0 ? "text-danger" : "text-ink"}`}>{formatBrl(listing.profit)}</dd>
                <dt className="text-ink-2">Margem</dt>
                <dd className="tabular flex items-center justify-end gap-1.5 text-right font-medium text-ink">
                    <span aria-hidden className="size-2 rounded-full" style={{ background: TONE_COLORS[tone] }} />
                    {listing.marginPct === null ? "—" : formatPct(listing.marginPct)}
                </dd>
                <dt className="text-ink-2">Unidades / pedidos</dt>
                <dd className="tabular text-right text-ink">
                    {listing.units} / {listing.orders}
                </dd>
            </dl>
            {listing.incomplete > 0 ? (
                <p className="mt-3 rounded-lg bg-warning-soft px-3 py-2 text-xs text-warning">
                    {listing.incomplete} venda(s) sem lucro calculado (falta custo, frete ou imposto).
                </p>
            ) : null}
            {listing.lossMaking > 0 ? (
                <p className="mt-2 rounded-lg bg-danger-soft px-3 py-2 text-xs text-danger">{listing.lossMaking} venda(s) com prejuízo.</p>
            ) : null}
            <div className="mt-3 flex gap-2">
                <Link href={`/ml-items/${listing.mlb}`} className={buttonVariants({ variant: "outline", size: "sm", className: "flex-1" })}>
                    Promoções
                </Link>
                <Link href={`/listing-sheets?mlb=${listing.mlb}`} className={buttonVariants({ variant: "outline", size: "sm", className: "flex-1" })}>
                    Ficha
                </Link>
            </div>
        </div>
    );
}

export function MaqueteView({ overview, days, periodLabel }: { overview: Overview; days: number; periodLabel: string }) {
    const [selected, setSelected] = useState<OverviewListing | null>(null);
    const [autoRotate, setAutoRotate] = useState(true);
    const controls = useRef<OrbitControlsImpl | null>(null);
    const container = useRef<HTMLDivElement>(null);
    const { totals } = overview;
    const tones = Object.keys(TONE_COLORS) as MarginTone[];

    function download() {
        const canvas = container.current?.querySelector("canvas");
        if (!canvas) return;
        const link = document.createElement("a");
        link.href = canvas.toDataURL("image/png");
        link.download = `maquete-${overview.to.slice(0, 10)}.png`;
        link.click();
    }

    return (
        <div ref={container} className="relative h-[calc(100dvh-13rem)] min-h-[32rem] overflow-hidden rounded-2xl border border-line bg-gradient-to-b from-[#f6f8fb] to-[#e3e8f0] shadow-card dark:from-[#1b2230] dark:to-[#0f141c]">
            <Scene
                overview={overview}
                days={days}
                selected={selected?.mlb ?? null}
                onSelect={setSelected}
                autoRotate={autoRotate && selected === null}
                controlsRef={controls}
            />

            <div className="pointer-events-none absolute top-4 left-4 z-10 grid max-w-[calc(100%-20rem)] grid-cols-2 gap-2 lg:grid-cols-4 [&>*]:pointer-events-auto">
                <Kpi label="Faturamento" value={formatBrl(totals.revenue)} hint={periodLabel} />
                <Kpi label="Lucro" value={formatBrl(totals.profit)} hint={totals.incomplete > 0 ? `${totals.incomplete} venda(s) sem cálculo` : "todas calculadas"} />
                <Kpi label="Margem" value={totals.marginPct === null ? "—" : formatPct(totals.marginPct)} hint={`${totals.lossMaking} com prejuízo`} />
                <Kpi label="Pedidos" value={String(totals.orders)} hint={`${totals.units} unidades`} />
            </div>

            {selected ? <ListingPanel listing={selected} onClose={() => setSelected(null)} /> : <OperationCards capacity={overview.capacity} />}

            <div className="absolute bottom-4 left-4 z-10 rounded-xl border border-line bg-surface/90 px-4 py-3 text-xs shadow-card backdrop-blur">
                <p className="mb-1.5 font-semibold text-ink">Prédios = anúncios · altura = faturamento</p>
                <ul className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
                    {tones.map((tone) => (
                        <li key={tone} className="flex items-center gap-1.5 text-ink-2">
                            <span aria-hidden className="size-2.5 rounded-sm" style={{ background: TONE_COLORS[tone] }} />
                            {TONE_LABELS[tone]}
                        </li>
                    ))}
                </ul>
                <p className="mt-1.5 text-ink-3">Galpão: caixas vermelhas duram menos de 7 dias, amarelas menos de 15</p>
                <p className="text-ink-3">Esteira: postos verdes com folga, amarelos no limite, vermelho = gargalo no pico</p>
                <p className="text-ink-3">Cerca azul = faturamento por dia</p>
            </div>

            <div className="absolute right-4 bottom-4 z-10 flex gap-2">
                <Button variant="outline" size="sm" onClick={() => setAutoRotate((value) => !value)} className="bg-surface/90">
                    {autoRotate ? <Pause aria-hidden /> : <Play aria-hidden />}
                    {autoRotate ? "Pausar giro" : "Girar"}
                </Button>
                <Button variant="outline" size="sm" onClick={() => controls.current?.reset()} className="bg-surface/90">
                    <RotateCcw aria-hidden />
                    Centralizar
                </Button>
                <Button variant="outline" size="sm" onClick={download} className="bg-surface/90">
                    <Camera aria-hidden />
                    Baixar imagem
                </Button>
            </div>

            {overview.listings.length === 0 ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center">
                    <p className="rounded-xl border border-line bg-surface/95 px-5 py-4 text-sm text-ink-2 shadow-card">
                        Nenhuma venda no período. Sincronize as vendas em Vendas para a cidade aparecer.
                    </p>
                </div>
            ) : null}
        </div>
    );
}
