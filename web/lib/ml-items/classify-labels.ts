import type { ClassifyBranch, ClassifyReason } from "@/lib/api-client";

export const CLASSIFY_BRANCH_LABELS: Record<ClassifyBranch, string> = {
    auto: "Entraria automaticamente",
    pending: "Ficaria pendente de revisão",
    skip: "Seria ignorada",
};

export const CLASSIFY_REASON_LABELS: Record<ClassifyReason, string> = {
    already_joined: "Já inscrito nesta promoção",
    floor_unreachable: "Margem mínima inalcançável com os parâmetros atuais",
    coupon_auto_managed: "Cupom gerenciado automaticamente pelo Mercado Livre",
    shared_missing_offer_ref: "Promoção compartilhada sem referência de oferta",
    shared_seller_percentage_within_ceiling: "Percentual do vendedor dentro do teto",
    seller_percentage_above_ceiling: "Percentual do vendedor acima do teto",
    price_candidate_missing_range: "Faixa de preço não informada pelo Mercado Livre",
    lightning_missing_ref_or_stock: "Oferta relâmpago sem referência ou estoque",
    campaign_forces_discount_below_floor: "A campanha exige desconto abaixo do preço mínimo seguro",
    price_deal_within_floor: "Preço da campanha acima do preço mínimo seguro",
    stopped: "Parada geral ligada: nada entra sozinho",
    auto_disabled: "Automático desligado: aguardando sua aprovação",
    daily_limit_reached: "Limite diário de entradas automáticas atingido",
    requires_approval_type: "Relâmpago e oferta do dia sempre pedem a sua aprovação",
    price_rise_above_cap: "O preço subiria mais de 20%: precisa da sua aprovação",
    changed_in_last_7_days: "Este anúncio já mudou nos últimos 7 dias: precisa da sua aprovação",
    one_price_promotion_per_run: "Só uma promoção de preço entra por rodada: esta aguarda a sua aprovação",
    join_not_confirmed: "O Mercado Livre não confirmou a entrada: confira o anúncio",
};
