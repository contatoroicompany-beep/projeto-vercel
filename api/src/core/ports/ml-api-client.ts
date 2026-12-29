import type {
    JoinPromotionInput,
    LeavePromotionInput,
    MLItemSnapshot,
    PromotionCandidate,
} from "../domain/ml-promotions.js";

export interface MLApiClient {
    getItem(accessToken: string, mlb: string): Promise<MLItemSnapshot>;
    getPromotionCandidates(accessToken: string, mlb: string): Promise<PromotionCandidate[]>;
    joinPromotion(
        accessToken: string,
        mlb: string,
        input: JoinPromotionInput,
    ): Promise<{ offerId: string }>;
    leavePromotion(accessToken: string, mlb: string, input: LeavePromotionInput): Promise<void>;
}
