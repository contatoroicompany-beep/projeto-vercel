import type { JoinPromotionInput } from "./ml-promotions.js";

export type ClassifyBranch = "auto" | "pending" | "skip";

export type ClassifyReason =
    | "already_joined"
    | "floor_unreachable"
    | "coupon_auto_managed"
    | "shared_missing_offer_ref"
    | "shared_seller_percentage_within_ceiling"
    | "seller_percentage_above_ceiling"
    | "price_candidate_missing_range"
    | "lightning_missing_ref_or_stock"
    | "campaign_forces_discount_below_floor"
    | "price_deal_within_floor"
    | "requires_approval_type";

export interface ClassifyDecision {
    branch: ClassifyBranch;
    reason: ClassifyReason;
    payload?: JoinPromotionInput;
}
