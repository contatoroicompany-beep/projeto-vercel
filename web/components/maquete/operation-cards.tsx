"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Clock, Gauge } from "lucide-react";
import type { CapacityReport, OperationToday } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { cn } from "cn";

function cutoffText(today: OperationToday): string | null {
    if (today.pickupCutoff === null || today.minutesToCutoff === null) return null;
    const minutes = today.minutesToCutoff;
    if (minutes <= 0) return `Corte das ${today.pickupCutoff} encerrado`;
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `Corte às ${today.pickupCutoff} · faltam ${h > 0 ? `${h}h` : ""}${String(m).padStart(h > 0 ? 2 : 1, "0")}${h > 0 ? "" : " min"}`;
}

/** Live: what's left to ship today. Polls once a minute; the rest of the maquete doesn't wait for it. */
function TodayCard() {
    const [today, setToday] = useState<OperationToday | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            try {
                const response = await fetch("/api/operation-today", { cache: "no-store" });
                if (!response.ok) throw new Error(String(response.status));
                const body = (await response.json()) as OperationToday;
                if (!cancelled) {
                    setToday(body);
                    setFailed(false);
                }
            } catch {
                if (!cancelled) setFailed(true);
            }
        };
        void load();
        const timer = window.setInterval(load, 60_000);
        return () => {
            cancelled = true;
            window.clearInterval(timer);
        };
    }, []);

    const cutoff = today ? cutoffText(today) : null;
    const late = today?.minutesToCutoff !== null && today?.minutesToCutoff !== undefined && today.minutesToCutoff <= 60 && (today.pending?.shipments ?? 0) > 0;
    return (
        <div className="rounded-xl border border-line bg-surface/90 px-4 py-3 shadow-card backdrop-blur">
            <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">
                <Clock aria-hidden className="size-3.5" /> Hoje no galpão
            </p>
            {today === null ? (
                <p className="mt-1 text-xs text-ink-2">{failed ? "Status indisponível agora." : "Consultando pedidos…"}</p>
            ) : (
                <>
                    <p className="tabular mt-0.5 text-lg font-semibold text-ink">
                        {today.pending === null ? "—" : today.pending.shipments}{" "}
                        <span className="text-sm font-normal text-ink-2">para separar</span>
                    </p>
                    <p className="text-xs text-ink-2">
                        {today.pending ? `${today.pending.units} unidades · ` : ""}
                        {today.pickedToday} separados · {today.labelsToday} etiquetas
                    </p>
                    {cutoff ? (
                        <p className={cn("mt-1 text-xs font-medium", late ? "text-danger" : "text-ink-2")}>{cutoff}</p>
                    ) : (
                        <Link href="/capacity" className="mt-1 block text-xs font-medium text-brand-blue hover:underline">
                            Informar horário de corte
                        </Link>
                    )}
                </>
            )}
        </div>
    );
}

function CapacityCard({ capacity }: { capacity: CapacityReport }) {
    const bottleneck = capacity.stations.find((station) => station.bottleneck);
    const fits = capacity.headroomPeak >= 0;
    return (
        <div className="rounded-xl border border-line bg-surface/90 px-4 py-3 shadow-card backdrop-blur">
            <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">
                    <Gauge aria-hidden className="size-3.5" /> Expedição
                </p>
                {capacity.estimated ? <Badge tone="warning">estimado</Badge> : null}
            </div>
            <p className="tabular mt-0.5 text-lg font-semibold text-ink">
                {capacity.lineCapacityPerDay} <span className="text-sm font-normal text-ink-2">ped/dia de capacidade</span>
            </p>
            <p className="text-xs text-ink-2">
                Média {capacity.demand.avgOrdersPerDay.toLocaleString("pt-BR")} · pico {capacity.demand.peakOrdersPerDay} ped/dia
            </p>
            {bottleneck ? (
                <p className={cn("mt-1 text-xs font-medium", fits ? "text-ink-2" : "text-danger")}>
                    {fits ? `Mais lento: ${bottleneck.label}` : `⚠ Gargalo no pico: ${bottleneck.label} (faltam ${-capacity.headroomPeak} ped/dia)`}
                </p>
            ) : null}
            <Link href="/capacity" className="mt-1 block text-xs font-medium text-brand-blue hover:underline">
                Ajustar postos e pessoas
            </Link>
        </div>
    );
}

export function OperationCards({ capacity }: { capacity: CapacityReport }) {
    return (
        <div className="absolute top-4 right-4 z-10 flex w-72 max-w-[calc(100%-2rem)] flex-col gap-2">
            <CapacityCard capacity={capacity} />
            <TodayCard />
        </div>
    );
}
