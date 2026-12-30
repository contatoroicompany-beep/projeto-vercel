import { tokenForItem } from "../ports/ml-auth-token-provider.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { MLApiClient } from "../ports/ml-api-client.js";
import type { AuditLogRepository } from "../ports/audit-log-repository.js";
import { resolveExitPlan } from "../domain/ml-promotions.js";
import type { ExitPlanItem, PromotionCandidate } from "../domain/ml-promotions.js";
import { MLApiError } from "../domain/errors.js";
import type { AccountControlsRepository } from "../ports/account-controls-repository.js";

export interface BulkExitInput {
    userId: string;
    mlbs: string[];
}

export interface BulkExitDeps {
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlApiClient: MLApiClient;
    auditLogRepository: AuditLogRepository;
    accountControlsRepository: Pick<AccountControlsRepository, "get">;
}

export interface BulkExitDryRunResult {
    totalExits: number;
    items: ExitPlanItem[];
    unreachable: string[];
}

export async function bulkExitDryRun(
    input: BulkExitInput,
    deps: BulkExitDeps,
): Promise<BulkExitDryRunResult> {

    const items: ExitPlanItem[] = [];
    const unreachable: string[] = [];

    for (const mlb of new Set(input.mlbs)) {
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
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: null,
                scenarioId: null,
                mlb,
                branch: "exit",
                action: "dry_run_exit",
                reason: `would_exit_${planItem.status}`,
                request: {
                    promotionId: planItem.promotionId,
                    promotionType: planItem.promotionType,
                },
                response: null,
            });
            items.push(planItem);
        }
    }

    return { totalExits: items.length, items, unreachable };
}
