import type { ActionLogAction, ActionLogRecord, PromotionCandidate } from "@/lib/api-client";
import type { StatusKind } from "@/components/ui/badge";
import { CLASSIFY_REASON_LABELS } from "@/lib/ml-items/classify-labels";

export const PROMOTION_TYPE_LABELS: Record<string, string> = {
    SELLER_CAMPAIGN: "Campanha do vendedor",
    DEAL: "Oferta tradicional",
    DOD: "Oferta do dia",
    LIGHTNING: "Oferta relâmpago",
    SMART: "Campanha co-participada",
    MARKETPLACE_CAMPAIGN: "Campanha do Mercado Livre",
    SELLER_COUPON_CAMPAIGN: "Cupom do vendedor",
};

export function promotionTypeLabel(type: string | null | undefined): string {
    if (!type) return "Promoção";
    return PROMOTION_TYPE_LABELS[type] ?? type;
}

export function promotionTypeOf(candidate: PromotionCandidate): string {
    return promotionTypeLabel(candidate.type);
}

/** Status shown for one automation log entry — always icon + text. */
export function actionStatus(action: ActionLogAction): StatusKind {
    switch (action) {
        case "enter_auto":
            return "joined";
        case "enter_upgrade":
            return "upgraded";
        case "pending_review":
            return "review";
        case "skip_item":
        case "dry_run_exit":
            return "skipped";
        case "exit_confirmed":
            return "completed";
        case "upgrade_failed":
        case "enter_auto_failed":
        case "exit_failed":
            return "failed";
    }
}

export const ACTION_LABELS: Record<ActionLogAction, string> = {
    enter_auto: "Aderiu",
    enter_upgrade: "Trocou promoção",
    pending_review: "Revisão necessária",
    skip_item: "Ignorado",
    upgrade_failed: "Falha ao trocar",
    enter_auto_failed: "Falha ao aderir",
    dry_run_exit: "Simulação de saída",
    exit_confirmed: "Saiu da promoção",
    exit_failed: "Falha ao sair",
};

const EXTRA_REASONS: Record<string, string> = {
    product_cost_not_found: "Custo do produto não informado.",
    pricing_parameters_not_found: "Nenhum parâmetro de margem cadastrado para este anúncio.",
    ml_credibility: "O Mercado Livre recusou o preço promocional por credibilidade de desconto.",
};

/** Plain-language "why" for a log entry: the recorded reason code, translated. */
export function reasonText(record: Pick<ActionLogRecord, "reason">): string {
    const known = (CLASSIFY_REASON_LABELS as Record<string, string>)[record.reason] ?? EXTRA_REASONS[record.reason];
    if (known) return known.endsWith(".") ? known : `${known}.`;
    return record.reason;
}
