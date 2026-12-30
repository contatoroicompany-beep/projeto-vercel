"use client";

import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp } from "lucide-react";
import type { AdsAdSummary } from "@/lib/api-client";
import { mapAdAction } from "@/app/(app)/ads/actions";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { brl, pct, xRoas } from "./format";
import { SignalBadge } from "./signal-badge";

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
            {state === "error" ? <span className="text-xs text-danger">código inválido</span> : null}
        </div>
    );
}

function Position({ ad }: { ad: AdsAdSummary }) {
    const { current, page, delta7 } = ad.position;
    if (current === null) return <span className="text-ink-3">sem registro</span>;
    return (
        <span className="tabular inline-flex items-center gap-1">
            {current}º{page ? ` (pág. ${page})` : ""}
            {delta7 !== null && delta7 !== 0 ? (
                <span className={delta7 < 0 ? "inline-flex items-center text-success" : "inline-flex items-center text-danger"}>
                    {delta7 < 0 ? <ArrowUp aria-hidden className="size-3" /> : <ArrowDown aria-hidden className="size-3" />}
                    {Math.abs(delta7)}
                    <span className="sr-only">{delta7 < 0 ? "lugares melhor em 7 dias" : "lugares pior em 7 dias"}</span>
                </span>
            ) : null}
        </span>
    );
}

export function AdsTable({ ads }: { ads: AdsAdSummary[] }) {
    const rows = [...ads].sort((a, b) => b.last7.investCents - a.last7.investCents);
    return (
        <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
            <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead>Anúncio</TableHead>
                        <TableHead className="px-2 text-right">Invest. 7d</TableHead>
                        <TableHead className="px-2 text-right">Receita 7d</TableHead>
                        <TableHead className="px-2 text-right">ROAS</TableHead>
                        <TableHead className="px-2 text-right">Equilíbrio</TableHead>
                        <TableHead className="px-2 text-right">ACOS</TableHead>
                        <TableHead className="px-2 text-right">Lucro 7d</TableHead>
                        <TableHead className="px-2">Posição</TableHead>
                        <TableHead className="px-2">Sinais</TableHead>
                        <TableHead className="px-2">Código no ML</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {rows.map((ad) => (
                        <TableRow key={ad.adKey}>
                            <TableCell className="min-w-36 max-w-48 px-2">
                                <p className="font-medium text-ink">{ad.adKey}</p>
                                <div className="text-xs text-ink-2">
                                    <span className="block truncate" title={ad.campaign ?? ""}>{ad.campaign ?? "sem campanha"}</span>
                                    {ad.paused ? <Badge className="mt-1">pausado</Badge> : null}
                                </div>
                            </TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right">{brl(ad.last7.investCents)}</TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right">{brl(ad.last7.revenueCents)}</TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right font-medium">{xRoas(ad.last7.roas)}</TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right text-ink-2">{ad.breakevenRoas === null ? "falta custo" : xRoas(ad.breakevenRoas)}</TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right">{pct(ad.last7.acos)}</TableCell>
                            <TableCell className="tabular whitespace-nowrap px-2 text-right">{ad.profit7AfterAdsCents === null ? "—" : brl(ad.profit7AfterAdsCents)}</TableCell>
                            <TableCell className="whitespace-nowrap px-2"><Position ad={ad} /></TableCell>
                            <TableCell className="px-2">
                                <div className="flex max-w-60 flex-wrap gap-1">
                                    {ad.signals.length === 0 ? <span className="text-xs text-ink-3">sem alerta</span> : ad.signals.map((signal) => <SignalBadge key={signal.code} signal={signal} />)}
                                </div>
                            </TableCell>
                            <TableCell className="px-2"><MapCell ad={ad} /></TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
        </div>
    );
}
