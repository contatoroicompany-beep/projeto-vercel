import { CheckCircle2, Info, XCircle } from "lucide-react";
import type { ActionLogRecord } from "@/lib/api-client";
import { formatBrl, formatDateTime, formatPct, formatPoints } from "@/lib/format";
import { ACTION_LABELS, actionStatus, promotionTypeLabel, reasonText } from "@/lib/labels";
import { StatusBadge } from "@/components/ui/badge";

function Figure({ label, value, tone }: { label: string; value: string; tone?: "success" | "danger" }) {
    return (
        <div className="rounded-lg bg-surface-muted px-3.5 py-3">
            <dt className="text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{label}</dt>
            <dd className={`tabular mt-1 text-lg font-semibold ${tone === "success" ? "text-success" : tone === "danger" ? "text-danger" : "text-ink"}`}>
                {value}
            </dd>
        </div>
    );
}

/**
 * The "why" of one automated decision: what happened, why, margin before/after, and the rule
 * that bounded it — all from the numbers recorded at decision time.
 */
export function DecisionExplanation({ entry, scenarioName }: { entry: ActionLogRecord; scenarioName: string | null }) {
    const explanation = entry.explanation ?? null;
    const floor = explanation?.floorMarginPct ?? null;
    const after = explanation?.marginAfterPct ?? null;
    const withinFloor = floor !== null && after !== null ? after >= floor : null;
    const status = actionStatus(entry.action);

    return (
        <div className="space-y-5">
            <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={status} label={ACTION_LABELS[entry.action]} />
                    {explanation?.promotionType ? (
                        <span className="text-sm text-ink-2">{promotionTypeLabel(explanation.promotionType)}</span>
                    ) : null}
                </div>
                <p className="text-xs text-ink-3">
                    {formatDateTime(entry.createdAt)} · <span className="font-mono">{entry.mlb}</span>
                    {scenarioName ? ` · cenário ${scenarioName}` : ""}
                </p>
            </div>

            <section>
                <h3 className="text-sm font-semibold text-ink">Por que aconteceu</h3>
                <p className="mt-1 text-sm text-ink-2">{reasonText(entry)}</p>
            </section>

            {explanation ? (
                <section className="space-y-3">
                    <h3 className="text-sm font-semibold text-ink">Números da decisão</h3>
                    <dl className="grid grid-cols-2 gap-2">
                        <Figure label="Desconto" value={explanation.discountPct !== null ? formatPct(explanation.discountPct) : "—"} />
                        <Figure
                            label="Preço promocional"
                            value={explanation.promotedPrice !== null ? formatBrl(explanation.promotedPrice) : "—"}
                        />
                        <Figure label="Margem antes" value={explanation.marginBeforePct !== null ? formatPct(explanation.marginBeforePct) : "—"} />
                        <Figure
                            label="Margem depois"
                            value={after !== null ? formatPct(after) : "—"}
                            tone={withinFloor === null ? undefined : withinFloor ? "success" : "danger"}
                        />
                        <Figure label="Piso configurado" value={floor !== null ? formatPct(floor) : "—"} />
                        <Figure
                            label="Preço mínimo seguro"
                            value={explanation.minSafePrice !== null ? formatBrl(explanation.minSafePrice) : "—"}
                        />
                    </dl>
                    {withinFloor !== null && floor !== null && after !== null ? (
                        withinFloor ? (
                            <p className="flex items-start gap-2 rounded-lg border border-success/20 bg-success-soft px-3.5 py-2.5 text-sm text-success">
                                <CheckCircle2 aria-hidden className="mt-0.5 size-4 shrink-0" />
                                Dentro da margem permitida: {formatPoints(after - floor)} acima do piso de {formatPct(floor)}.
                            </p>
                        ) : (
                            <p className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger-soft px-3.5 py-2.5 text-sm text-danger">
                                <XCircle aria-hidden className="mt-0.5 size-4 shrink-0" />
                                Ficaria {formatPoints(floor - after)} abaixo do piso de {formatPct(floor)} — por isso a automação não aderiu.
                            </p>
                        )
                    ) : null}
                </section>
            ) : (
                <p className="flex items-start gap-2 rounded-lg bg-surface-muted px-3.5 py-2.5 text-sm text-ink-2">
                    <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3" />
                    Sem cálculo de margem registrado para esta decisão — normalmente porque faltava o custo ou a regra do anúncio.
                </p>
            )}
        </div>
    );
}
