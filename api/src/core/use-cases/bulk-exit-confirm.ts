import { tokenForItem } from "../ports/ml-auth-token-provider.js";
import type { AnyCampaignType, PromotionCandidate } from "../domain/ml-promotions.js";
import { resolveExitPlan } from "../domain/ml-promotions.js";
import { MLApiError, OperationStoppedError } from "../domain/errors.js";
import type { BulkExitDeps, BulkExitInput } from "./bulk-exit-dry-run.js";

export interface ExitResultItem {
    mlb: string;
    promotionId: string;
    promotionType: AnyCampaignType;
    success: boolean;
    error?: string;
}

export interface BulkExitConfirmResult {
    exited: number;
    failed: number;
    unreachable: string[];
    items: ExitResultItem[];
}

export async function bulkExitConfirm(
    input: BulkExitInput,
    deps: BulkExitDeps,
): Promise<BulkExitConfirmResult> {
    // A parada geral vale para toda escrita na conta, não só para o automático.
    if ((await deps.accountControlsRepository.get(input.userId)).stopAll) {
        throw new OperationStoppedError();
    }

    const items: ExitResultItem[] = [];
    const unreachable: string[] = [];
    let exited = 0;
    let failed = 0;

    for (const mlb of new Set(input.mlbs)) {
        // A parada geral também corta o lote em andamento: confere a cada anúncio.
        if ((await deps.accountControlsRepository.get(input.userId)).stopAll) {
            throw new OperationStoppedError();
        }
        const accessToken = await tokenForItem(deps.mlAuthTokenProvider, input.userId, mlb);
        let candidates: PromotionCandidate[];
        try {
            candidates = await deps.mlApiClient.getPromotionCandidates(accessToken, mlb);
        } catch (err) {
            if (!(err instanceof MLApiError)) {
                throw err;
            }
            unreachable.push(mlb);
            continue;
        }

        for (const planItem of resolveExitPlan(mlb, candidates)) {
            try {
                await deps.mlApiClient.leavePromotion(accessToken, mlb, {
                    promotionId: planItem.promotionId,
                    promotionType: planItem.promotionType,
                });
                exited++;
                items.push({
                    mlb,
                    promotionId: planItem.promotionId,
                    promotionType: planItem.promotionType,
                    success: true,
                });
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: null,
                    scenarioId: null,
                    mlb,
                    branch: "exit",
                    action: "exit_confirmed",
                    reason: `exited_${planItem.status}`,
                    request: {
                        promotionId: planItem.promotionId,
                        promotionType: planItem.promotionType,
                    },
                    response: null,
                });
            } catch (err) {
                if (!(err instanceof MLApiError)) {
                    throw err;
                }
                failed++;
                items.push({
                    mlb,
                    promotionId: planItem.promotionId,
                    promotionType: planItem.promotionType,
                    success: false,
                    error: err.message,
                });
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: null,
                    scenarioId: null,
                    mlb,
                    branch: "exit",
                    action: "exit_failed",
                    reason: err.message,
                    request: {
                        promotionId: planItem.promotionId,
                        promotionType: planItem.promotionType,
                    },
                    response: {
                        error: { message: err.message, status: err.status, mlErrorCode: err.mlErrorCode },
                    },
                });
            }
        }
    }

    return { exited, failed, unreachable, items };
}
