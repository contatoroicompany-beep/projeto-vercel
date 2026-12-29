import type { Cents } from "./money.js";

export type PromotionStatus = "candidate" | "started" | "pending" | "programmed";

export type PriceCampaignType = "SELLER_CAMPAIGN" | "DEAL" | "DOD" | "LIGHTNING";
export type SharedCampaignType = "SMART" | "MARKETPLACE_CAMPAIGN";
export type AnyCampaignType = PriceCampaignType | SharedCampaignType | "SELLER_COUPON_CAMPAIGN";

export interface PriceCandidate {
    kind: "price";
    type: PriceCampaignType;
    status: PromotionStatus;
    id: string;
    refId?: string;
    originalPrice: Cents;
    minDiscountedPrice?: Cents;
    maxDiscountedPrice?: Cents;
    suggestedDiscountedPrice?: Cents;
    /** Current price of an already-joined adhesion with no discount range (mirrors SharedCandidate.price). */
    price?: Cents;
    /** Promotion's own stock cap (LIGHTNING), distinct from the item's available_quantity. */
    stock?: number;
}

export interface SharedCandidate {
    kind: "shared";
    type: SharedCampaignType;
    status: PromotionStatus;
    id: string;
    refId?: string;
    price: Cents;
    meliPercentage: number;
    sellerPercentage: number;
}

export interface CouponCandidate {
    kind: "coupon";
    type: "SELLER_COUPON_CAMPAIGN";
    status: PromotionStatus;
    id: string;
}

export type PromotionCandidate = PriceCandidate | SharedCandidate | CouponCandidate;

export type JoinPromotionInput =
    | { kind: "price"; promotionType: PriceCampaignType; promotionId: string; dealPrice: Cents; stock?: number }
    | { kind: "shared"; promotionType: SharedCampaignType; promotionId: string; offerId: string }
    | { kind: "coupon"; promotionType: "SELLER_COUPON_CAMPAIGN"; promotionId: string };

export interface LeavePromotionInput {
    promotionId: string;
    promotionType: AnyCampaignType;
}

export interface MLItemSnapshot {
    mlb: string;
    title: string;
    price: Cents;
    availableQuantity: number;
    status: string;
}

export interface ExitPlanItem {
    mlb: string;
    promotionId: string;
    promotionType: AnyCampaignType;
    status: PromotionStatus;
}

const EXIT_ELIGIBLE_STATUSES: ReadonlySet<PromotionStatus> = new Set([
    "started",
    "pending",
    "programmed",
]);

export function resolveExitPlan(mlb: string, candidates: PromotionCandidate[]): ExitPlanItem[] {
    return candidates
        .filter((candidate) => EXIT_ELIGIBLE_STATUSES.has(candidate.status))
        .map((candidate) => ({
            mlb,
            promotionId:
                candidate.type === "LIGHTNING" && candidate.refId !== undefined
                    ? candidate.refId
                    : candidate.id,
            promotionType: candidate.type,
            status: candidate.status,
        }));
}
