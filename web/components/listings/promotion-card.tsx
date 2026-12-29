import type { PromotionCandidate, PromotionPreviewEntry } from "@/lib/api-client";
import { formatBrl, formatPct, formatPoints } from "@/lib/format";
import { promotionTypeOf } from "@/lib/labels";
import { CLASSIFY_REASON_LABELS } from "@/lib/ml-items/classify-labels";
import { Badge, StatusBadge, type StatusKind } from "@/components/ui/badge";
import { cn } from "cn";

const CANDIDATE_STATUS: Record<PromotionCandidate["status"], string> = {
    candidate: "Disponível",
    started: "Participando",
    pending: "Aguardando início",
    programmed: "Programada",
};

function Row({ label, value, emphasis }: { label: string; value: React.ReactNode; emphasis?: boolean }) {
    return (
        <div className="flex items-baseline justify-between gap-4 py-1.5">
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className={cn("tabular text-right text-sm", emphasis ? "font-semibold text-ink" : "text-ink")}>{value}</dd>
        </div>
    );
}

function rangeText(candidate: PromotionCandidate): string | null {
    if (candidate.kind === "price" && candidate.minDiscountedPrice !== undefined && candidate.maxDiscountedPrice !== undefined) {
        return `${formatBrl(candidate.minDiscountedPrice)} – ${formatBrl(candidate.maxDiscountedPrice)}`;
    }
    if (candidate.kind === "shared") {
        return `Você banca ${candidate.sellerPercentage}% · Mercado Livre ${candidate.meliPercentage}%`;
    }
    return null;
}

/**
 * One promotion, framed as a decision: numbers first, then the verdict, then one sentence
 * that says why — the seller should never have to infer the reasoning.
 */
export function PromotionCard({
    entry,
    listPrice,
    currentMarginPct,
    floorMarginPct,
}: {
    entry: PromotionPreviewEntry;
    /** Cents. */
    listPrice: number;
    currentMarginPct: number | null;
    floorMarginPct: number;
}) {
    const { candidate, decision, impact } = entry;
    const marginAfter = impact?.marginAfterPct ?? null;
    const discount = impact ? 1 - impact.effectivePrice / listPrice : null;

    let verdict: { status: StatusKind; label: string };
    let explanation: string;
    if (decision.reason === "already_joined") {
        verdict = { status: "joined", label: "Já participa" };
        explanation = "O anúncio já participa desta promoção — a automação não faz nada aqui.";
    } else if (decision.reason === "coupon_auto_managed") {
        verdict = { status: "skipped", label: "Gerenciado pelo ML" };
        explanation = "Cupons são aplicados pelo próprio Mercado Livre; a automação não interfere.";
    } else if (decision.branch === "auto") {
        verdict = { status: "safe", label: "Promoção segura" };
        explanation =
            marginAfter !== null
                ? `Mesmo aderindo à promoção, este anúncio permanece ${formatPoints(marginAfter - floorMarginPct)} acima da sua margem mínima.`
                : "O preço promocional fica acima do preço mínimo seguro calculado para este anúncio.";
    } else if (decision.branch === "pending") {
        verdict = { status: "review", label: "Revisão necessária" };
        explanation = `${CLASSIFY_REASON_LABELS[decision.reason]}. A automação não adere sozinha — decida manualmente.`;
    } else {
        verdict = { status: "risk", label: "Não aderir" };
        explanation =
            marginAfter !== null && marginAfter < floorMarginPct
                ? `Esta promoção levaria a margem para ${formatPct(marginAfter)}, ${formatPoints(floorMarginPct - marginAfter)} abaixo do seu piso de ${formatPct(floorMarginPct)}. A automação não vai aderir.`
                : `${CLASSIFY_REASON_LABELS[decision.reason]}. A automação não vai aderir.`;
    }

    const range = rangeText(candidate);

    return (
        <article className="rounded-xl border border-line bg-surface shadow-card transition-shadow hover:shadow-raised">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line px-5 py-4">
                <div>
                    <h3 className="text-[0.9375rem] font-semibold text-ink">{promotionTypeOf(candidate)}</h3>
                    <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-3">
                        <span className="font-mono">{candidate.id}</span>
                        <Badge>{CANDIDATE_STATUS[candidate.status]}</Badge>
                    </p>
                </div>
                {discount !== null && discount > 0 ? (
                    <Badge tone="brand" className="text-[0.8125rem]">
                        {formatPct(discount)} OFF
                    </Badge>
                ) : null}
            </header>

            <dl className="divide-y divide-line/70 px-5 py-2">
                <Row label="Preço normal" value={formatBrl(listPrice)} />
                <Row label="Preço promocional" value={impact ? formatBrl(impact.effectivePrice) : "—"} emphasis />
                {range ? <Row label="Faixa permitida" value={range} /> : null}
                <Row label="Margem atual" value={currentMarginPct !== null ? formatPct(currentMarginPct) : "—"} />
                <Row
                    label="Margem após promoção"
                    value={
                        marginAfter !== null ? (
                            <span className={marginAfter >= floorMarginPct ? "text-success" : "text-danger"}>
                                {formatPct(marginAfter)}
                            </span>
                        ) : (
                            "—"
                        )
                    }
                    emphasis
                />
                <Row label="Margem mínima" value={formatPct(floorMarginPct)} />
            </dl>

            <footer className="space-y-2 rounded-b-xl border-t border-line bg-surface-muted px-5 py-4">
                <StatusBadge status={verdict.status} label={verdict.label} />
                <p className="text-sm text-ink-2">{explanation}</p>
            </footer>
        </article>
    );
}

/** Candidate that couldn't be classified (missing cost/rules): shows what ML offers, no verdict. */
export function UnclassifiedPromotionCard({ candidate }: { candidate: PromotionCandidate }) {
    const range = rangeText(candidate);
    return (
        <article className="rounded-xl border border-dashed border-line-strong bg-surface px-5 py-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-ink">{promotionTypeOf(candidate)}</h3>
                <Badge>{CANDIDATE_STATUS[candidate.status]}</Badge>
            </div>
            {range ? <p className="tabular mt-1 text-sm text-ink-2">{range}</p> : null}
            <p className="mt-2 text-xs text-ink-3">Sem cálculo de margem até os dados acima serem preenchidos.</p>
        </article>
    );
}
