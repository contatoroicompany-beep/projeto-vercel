import type { AdsDayRowDto } from "@/lib/api-client";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { History } from "lucide-react";
import { brl, longDay, pct, xRoas } from "./format";

/** Histórico por anúncio e dia: o que a planilha de acompanhamento guardava, agora dentro do sistema. */
export function AdsHistory({ rows, adKeys, filters }: { rows: AdsDayRowDto[]; adKeys: string[]; filters: { from: string; to: string; ad: string } }) {
    const filtered = rows.filter((row) => !filters.ad || row.adKey === filters.ad);
    const shown = [...filtered].sort((a, b) => b.day.localeCompare(a.day) || a.adKey.localeCompare(b.adKey)).slice(0, 400);
    const invest = filtered.reduce((sum, row) => sum + row.investCents, 0);
    const revenue = filtered.reduce((sum, row) => sum + row.revenueCents, 0);
    return (
        <div className="space-y-4">
            <form method="get" className="flex flex-wrap items-end gap-3 rounded-xl border border-line bg-surface p-4 shadow-card">
                <input type="hidden" name="tab" value="historico" />
                <label className="text-xs text-ink-2">
                    De
                    <input type="date" name="from" defaultValue={filters.from} className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink" />
                </label>
                <label className="text-xs text-ink-2">
                    Até
                    <input type="date" name="to" defaultValue={filters.to} className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink" />
                </label>
                <label className="text-xs text-ink-2">
                    Anúncio
                    <select name="ad" defaultValue={filters.ad} className="mt-1 block h-9 rounded-lg border border-line-strong bg-surface px-2 text-sm text-ink">
                        <option value="">Todos</option>
                        {adKeys.map((key) => (
                            <option key={key} value={key}>{key}</option>
                        ))}
                    </select>
                </label>
                <button type="submit" className="h-9 rounded-lg bg-brand-blue px-4 text-sm font-medium text-white hover:bg-brand-blue-hover">Filtrar</button>
                <p className="ml-auto text-xs text-ink-2">
                    {filtered.length} linhas · investimento {brl(invest)} · receita do Ads {brl(revenue)} · ROAS {xRoas(invest > 0 ? revenue / invest : null)}
                </p>
            </form>
            {shown.length === 0 ? (
                <EmptyState icon={History} title="Nenhuma linha neste filtro" description="Ajuste as datas ou o anúncio, ou importe a planilha na aba Importar." />
            ) : (
                <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-card">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Data</TableHead>
                                <TableHead>Anúncio</TableHead>
                                <TableHead>Campanha</TableHead>
                                <TableHead className="text-right">Investimento</TableHead>
                                <TableHead className="text-right">Faturamento</TableHead>
                                <TableHead className="text-right">Vendas</TableHead>
                                <TableHead className="text-right">ROAS</TableHead>
                                <TableHead className="text-right">ACOS</TableHead>
                                <TableHead>Palavra · pág. · pos.</TableHead>
                                <TableHead>Anotação</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {shown.map((row) => (
                                <TableRow key={`${row.day}|${row.adKey}`}>
                                    <TableCell className="tabular whitespace-nowrap">
                                        {longDay(row.day)}
                                        {row.isPartial ? <Badge tone="warning" className="ml-1">parcial</Badge> : null}
                                    </TableCell>
                                    <TableCell className="font-medium">{row.adKey}</TableCell>
                                    <TableCell className="max-w-56 truncate text-ink-2" title={row.campaign ?? ""}>{row.campaign ?? "—"}</TableCell>
                                    <TableCell className="tabular text-right">{brl(row.investCents)}</TableCell>
                                    <TableCell className="tabular text-right">{brl(row.revenueCents)}</TableCell>
                                    <TableCell className="tabular text-right">{row.unitsAds}</TableCell>
                                    <TableCell className="tabular text-right">{xRoas(row.investCents > 0 ? row.revenueCents / row.investCents : null)}</TableCell>
                                    <TableCell className="tabular text-right">{pct(row.revenueCents > 0 ? row.investCents / row.revenueCents : null)}</TableCell>
                                    <TableCell className="text-xs text-ink-2">{[row.keyword, row.page ? `pág. ${row.page}` : null, row.position ? `${row.position}º` : null].filter(Boolean).join(" · ") || "—"}</TableCell>
                                    <TableCell className="max-w-64 truncate text-xs text-ink-2" title={row.note ?? ""}>{row.note ?? ""}</TableCell>
                                </TableRow>
                            ))}
                        </TableBody>
                    </Table>
                </div>
            )}
            {filtered.length > shown.length ? <p className="text-xs text-ink-2">Mostrando as {shown.length} linhas mais recentes de {filtered.length}. Use o filtro para ver as outras.</p> : null}
        </div>
    );
}
