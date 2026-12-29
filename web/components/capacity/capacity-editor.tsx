"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Gauge, Loader2 } from "lucide-react";
import type { CapacityReport, OperationSettings, Station } from "@/lib/api-client";
import { parseLocaleNumber } from "@/lib/format";
import { saveOperationAction } from "@/app/(app)/capacity/actions";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MetricCard } from "@/components/ui/metric-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/components/ui/toast";
import { cn } from "cn";

type Row = { key: Station["key"]; label: string; people: string; hoursPerDay: string; ordersPerPersonHour: string };

const STATUS_TONE = { folga: "success", atencao: "warning", gargalo: "danger" } as const;
const STATUS_LABEL = { folga: "Com folga", atencao: "No limite", gargalo: "Gargalo" } as const;

function num(raw: string): number | null {
    const value = parseLocaleNumber(raw);
    return value === null || value < 0 ? null : value;
}

/** Edits the stations and shows, live, what each one can ship against the real demand. */
export function CapacityEditor({ settings, capacity }: { settings: OperationSettings; capacity: CapacityReport }) {
    const router = useRouter();
    const toast = useToast();
    const [pending, startTransition] = useTransition();
    const [error, setError] = useState<string | null>(null);
    const [cutoff, setCutoff] = useState(settings.pickupCutoff ?? "");
    const [rows, setRows] = useState<Row[]>(
        settings.stations.map((s) => ({
            key: s.key,
            label: s.label,
            people: String(s.people),
            hoursPerDay: String(s.hoursPerDay).replace(".", ","),
            ordersPerPersonHour: String(s.ordersPerPersonHour).replace(".", ","),
        })),
    );
    const measured = capacity.measuredPickingRate;
    const { avgOrdersPerDay, peakOrdersPerDay, peakDay } = capacity.demand;

    // Same rule as the API: people × hours × pace; the picking pace comes from real scans when there are enough.
    const live = rows.map((row) => {
        const people = num(row.people) ?? 0;
        const hours = num(row.hoursPerDay) ?? 0;
        const pace = row.key === "separacao" && measured !== null && people > 0 ? measured / people : (num(row.ordersPerPersonHour) ?? 0);
        const perDay = Math.floor(people * hours * pace);
        const utilization = perDay > 0 ? peakOrdersPerDay / perDay : peakOrdersPerDay > 0 ? Infinity : 0;
        return { ...row, perDay, utilization, measured: row.key === "separacao" && measured !== null && people > 0 };
    });
    const lineCapacity = live.length ? Math.min(...live.map((row) => row.perDay)) : 0;
    const bottleneck = live.reduce((min, row) => (row.perDay < min.perDay ? row : min), live[0]!);
    const status = (u: number) => (u > 1 ? "gargalo" : u >= 0.75 ? "atencao" : "folga") as keyof typeof STATUS_LABEL;

    function save() {
        const stations: Station[] = [];
        for (const row of rows) {
            const people = num(row.people);
            const hours = num(row.hoursPerDay);
            const pace = num(row.ordersPerPersonHour);
            if (people === null || !Number.isInteger(people) || hours === null || hours > 24 || pace === null) {
                return setError(`Revise os números de "${row.label}".`);
            }
            stations.push({ key: row.key, label: row.label, people, hoursPerDay: hours, ordersPerPersonHour: pace });
        }
        if (cutoff !== "" && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(cutoff)) return setError("Horário de corte no formato HH:MM, ex.: 13:00.");
        setError(null);
        startTransition(async () => {
            const result = await saveOperationAction({ stations, pickupCutoff: cutoff === "" ? null : cutoff });
            if (!result.ok) return setError(result.error);
            toast("Operação salva. A maquete e o gargalo já usam os novos números.", "success");
            router.refresh();
        });
    }

    const set = (index: number, field: keyof Row) => (event: React.ChangeEvent<HTMLInputElement>) =>
        setRows((current) => current.map((row, i) => (i === index ? { ...row, [field]: event.target.value } : row)));

    return (
        <div className="space-y-6">
            {capacity.estimated ? (
                <div className="flex items-start gap-3 rounded-xl border border-warning/30 bg-warning-soft px-5 py-4 text-sm">
                    <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
                    <p className="text-ink">
                        <strong>Números estimados.</strong> Informe quantas pessoas trabalham em cada posto, quantas horas e o ritmo de cada uma, e salve —
                        até lá o gargalo é só uma estimativa.
                    </p>
                </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard label="Capacidade da expedição" value={`${lineCapacity} ped/dia`} icon={Gauge} tone="info" context={`limitada por ${bottleneck?.label ?? "—"}`} />
                <MetricCard label="Demanda média" value={`${avgOrdersPerDay.toLocaleString("pt-BR")} ped/dia`} icon={Gauge} tone="brand" context="últimos 30 dias" />
                <MetricCard
                    label="Pico de pedidos"
                    value={`${peakOrdersPerDay} ped/dia`}
                    icon={Gauge}
                    tone="warning"
                    context={peakDay ? `em ${peakDay.split("-").reverse().join("/")}` : "sem vendas no período"}
                />
                <MetricCard
                    label="Folga no pico"
                    value={`${lineCapacity - peakOrdersPerDay >= 0 ? "+" : ""}${lineCapacity - peakOrdersPerDay} ped/dia`}
                    icon={AlertTriangle}
                    tone={lineCapacity >= peakOrdersPerDay ? "success" : "warning"}
                    context={lineCapacity >= peakOrdersPerDay ? "o pico cabe na operação" : "no pico, pedidos ficam para o dia seguinte"}
                />
            </div>

            <div className="rounded-xl border border-line bg-surface shadow-card">
                <div className="border-b border-line px-5 py-4">
                    <h2 className="text-sm font-semibold text-ink">Postos do galpão</h2>
                    <p className="text-xs text-ink-2">Todo pedido passa pelos três postos, em sequência: o mais lento define quanto o galpão despacha por dia.</p>
                </div>
                <Table>
                    <TableHeader>
                        <TableRow>
                            <TableHead>Posto</TableHead>
                            <TableHead className="text-right">Pessoas</TableHead>
                            <TableHead className="text-right">Horas/dia</TableHead>
                            <TableHead className="text-right">Pedidos por pessoa/hora</TableHead>
                            <TableHead className="text-right">Capacidade</TableHead>
                            <TableHead className="w-56">Uso no pico</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {live.map((row, index) => {
                            const st = status(row.utilization);
                            const isBottleneck = row.key === bottleneck?.key;
                            return (
                                <TableRow key={row.key} className={isBottleneck ? "bg-danger-soft/30" : undefined}>
                                    <TableCell>
                                        <p className="font-medium text-ink">{row.label}</p>
                                        {isBottleneck ? (
                                            <Badge tone="danger" className="mt-1">
                                                ⚠ Gargalo
                                            </Badge>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Input aria-label={`Pessoas em ${row.label}`} inputMode="numeric" className="ml-auto h-8 w-20 text-right tabular-nums" value={row.people} onChange={set(index, "people")} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Input aria-label={`Horas em ${row.label}`} inputMode="decimal" className="ml-auto h-8 w-20 text-right tabular-nums" value={row.hoursPerDay} onChange={set(index, "hoursPerDay")} />
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <Input
                                            aria-label={`Ritmo em ${row.label}`}
                                            inputMode="decimal"
                                            className="ml-auto h-8 w-24 text-right tabular-nums"
                                            value={row.ordersPerPersonHour}
                                            onChange={set(index, "ordersPerPersonHour")}
                                            disabled={row.measured}
                                        />
                                        {row.measured ? (
                                            <p className="mt-1 text-xs text-success">medido na bipagem: {measured} ped/h no total</p>
                                        ) : null}
                                    </TableCell>
                                    <TableCell className="tabular text-right font-semibold text-ink">{row.perDay} ped/dia</TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-muted">
                                                <div
                                                    className={cn(
                                                        "h-full rounded-full",
                                                        st === "gargalo" ? "bg-danger" : st === "atencao" ? "bg-warning" : "bg-success",
                                                    )}
                                                    style={{ width: `${Math.min(100, row.utilization * 100)}%` }}
                                                />
                                            </div>
                                            <span className="tabular w-12 text-right text-xs text-ink-2">
                                                {Number.isFinite(row.utilization) ? `${Math.round(row.utilization * 100)}%` : "—"}
                                            </span>
                                            <Badge tone={STATUS_TONE[st]}>{STATUS_LABEL[st]}</Badge>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })}
                    </TableBody>
                </Table>
                <div className="flex flex-col gap-4 border-t border-line px-5 py-4 sm:flex-row sm:items-end sm:justify-between">
                    <label className="flex flex-col gap-1 text-sm font-medium text-ink">
                        Horário de corte da coleta (Mercado Livre)
                        <Input placeholder="13:00" className="h-9 w-32 tabular-nums" value={cutoff} onChange={(event) => setCutoff(event.target.value)} />
                        <span className="text-xs font-normal text-ink-2">Até que horas os pedidos precisam estar prontos para a coleta do dia.</span>
                    </label>
                    <div className="flex items-center gap-3">
                        {error ? <p className="text-sm font-medium text-danger">{error}</p> : null}
                        <Button onClick={save} disabled={pending}>
                            {pending ? <Loader2 aria-hidden className="animate-spin" /> : null}
                            Salvar operação
                        </Button>
                    </div>
                </div>
            </div>
            <p className="text-xs text-ink-3">
                O ritmo da separação passa a ser medido automaticamente a partir das bipagens na tela Separação (mediana das horas com pelo menos 3
                pedidos, nos últimos 14 dias) — assim que houver 5 horas de trabalho registradas.
            </p>
        </div>
    );
}
