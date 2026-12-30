import { FlaskConical } from "lucide-react";
import type { AdsAdjustmentDto } from "@/lib/api-client";
import { EmptyState } from "@/components/ui/empty-state";
import { longDay } from "./format";

function Field({ label, value }: { label: string; value: string | null }) {
    if (!value) return null;
    return (
        <div>
            <dt className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</dt>
            <dd className="mt-0.5 text-sm text-ink-2">{value}</dd>
        </div>
    );
}

/** Registro de ajustes: cada mudança é um teste, com hipótese, regra de recuo, resultado e aprendizado. */
export function AdsAdjustments({ adjustments }: { adjustments: AdsAdjustmentDto[] }) {
    if (adjustments.length === 0) {
        return <EmptyState icon={FlaskConical} title="Nenhum ajuste registrado" description="Importe a planilha para trazer o Registro de ajustes, com as hipóteses e os aprendizados de cada teste." />;
    }
    const sorted = [...adjustments].sort((a, b) => (b.day ?? "").localeCompare(a.day ?? "") || b.code.localeCompare(a.code));
    return (
        <ul className="space-y-3">
            {sorted.map((item) => (
                <li key={item.code} className="rounded-xl border border-line bg-surface p-5 shadow-card">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-ink">
                            <span className="tabular mr-2 rounded bg-surface-muted px-1.5 py-0.5 text-xs text-ink-2">{item.code}</span>
                            {item.change ?? "Ajuste"}
                        </p>
                        <p className="text-xs text-ink-2">
                            {item.day ? longDay(item.day) : ""}
                            {item.target ? ` · ${item.target}` : ""}
                            {item.status ? ` · ${item.status}` : ""}
                        </p>
                    </div>
                    <dl className="mt-3 grid gap-3 sm:grid-cols-2">
                        <Field label="Por quê (hipótese)" value={item.hypothesis} />
                        <Field label="O que esperamos" value={item.expected} />
                        <Field label="Regra de recuo" value={item.rollback} />
                        <Field label="Antes" value={item.beforeText} />
                        <Field label={item.reviewOn ? `Depois (revisão em ${longDay(item.reviewOn)})` : "Depois"} value={item.afterText} />
                        <Field label="Resultado" value={item.result} />
                    </dl>
                    {item.learning ? (
                        <p className="mt-3 rounded-lg bg-brand-yellow-soft px-3 py-2 text-sm text-brand-yellow-ink">
                            <strong>Aprendizado:</strong> {item.learning}
                        </p>
                    ) : null}
                </li>
            ))}
        </ul>
    );
}
