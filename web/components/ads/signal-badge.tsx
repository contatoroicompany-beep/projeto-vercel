import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import type { AdsSignal } from "@/lib/api-client";
import { Badge, type BadgeTone } from "@/components/ui/badge";

const LABELS: Record<AdsSignal["code"], string> = {
    loss_before_ads: "Perde na venda",
    below_breakeven: "Prejuízo no Ads",
    no_breakeven: "Falta custo",
    cut_acos_35_3d: "ACOS alto 3 dias",
    cut_spend_without_sale_7d: "Gasto sem venda",
    scale_candidate: "Pode crescer",
    learning_lock: "Aguardar 7 dias",
    position_dropped: "Posição caiu",
    buying_ranking: "Comprando ranking",
    stopped_spending: "Parou de gastar",
};

const TONES: Record<AdsSignal["severity"], { tone: BadgeTone; Icon: typeof Info }> = {
    critical: { tone: "danger", Icon: OctagonAlert },
    warning: { tone: "warning", Icon: AlertTriangle },
    good: { tone: "success", Icon: CheckCircle2 },
    info: { tone: "info", Icon: Info },
};

/** Sinal do anúncio: sempre ícone + palavra, nunca só cor. A frase completa fica no título. */
export function SignalBadge({ signal }: { signal: AdsSignal }) {
    const { tone, Icon } = TONES[signal.severity];
    return (
        <Badge tone={tone} title={signal.text}>
            <Icon aria-hidden />
            {LABELS[signal.code]}
        </Badge>
    );
}
