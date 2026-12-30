import { tokenForItem } from "../ports/ml-auth-token-provider.js";
import type { MLAuthTokenProvider } from "../ports/ml-auth-token-provider.js";
import type { MLApiClient } from "../ports/ml-api-client.js";
import type { PricingRepository } from "../ports/pricing-repository.js";
import type { AuditLogRepository } from "../ports/audit-log-repository.js";
import { MLApiError } from "../domain/errors.js";
import type {
    JoinPromotionInput,
    PromotionCandidate,
} from "../domain/ml-promotions.js";
import type {
    PricingCalculationResult,
    PricingParameters,
    ProductCost,
} from "../domain/pricing.js";
import { classify } from "../engine/classify.js";
import { resolveProtection } from "./resolve-protection.js";
import { evaluateAutoGate } from "../domain/auto-gate.js";
import type { AccountControlsRepository } from "../ports/account-controls-repository.js";

export interface ActOnProductInput {
    mlb: string;
    userId: string;
    scenarioId: string;
    sweepId: string | null;
}

export interface ActOnProductDeps {
    mlAuthTokenProvider: MLAuthTokenProvider;
    mlApiClient: MLApiClient;
    pricingRepository: PricingRepository;
    auditLogRepository: AuditLogRepository;
    accountControlsRepository: AccountControlsRepository;
}

export interface ActOnProductResult {
    auto: number;
    pending: number;
    skip: number;
}

type AuditRequestPayload = {
    candidate: PromotionCandidate;
    pricingInput: {
        productCost: ProductCost;
        parameters: PricingParameters;
        formulaVersion: string;
    };
    pricingResult: PricingCalculationResult;
    join?: JoinPromotionInput;
};

type AuditErrorResponse = {
    error: {
        message: string;
        status: number;
        mlErrorCode?: string;
    };
};

export async function actOnProduct(
    input: ActOnProductInput,
    deps: ActOnProductDeps,
): Promise<ActOnProductResult> {
    const accessToken = await tokenForItem(deps.mlAuthTokenProvider, input.userId, input.mlb);
    const item = await deps.mlApiClient.getItem(accessToken, input.mlb);

    if (item.status !== "active") {
        return { auto: 0, pending: 0, skip: 0 };
    }

    const candidates = await deps.mlApiClient.getPromotionCandidates(
        accessToken,
        input.mlb,
    );
    if (candidates.length === 0) {
        return { auto: 0, pending: 0, skip: 0 };
    }

    const protection = await resolveProtection(
        deps,
        input.userId,
        input.mlb,
        item.price,
    );
    if (
        protection.kind === "product_cost_missing" ||
        protection.kind === "pricing_parameters_missing"
    ) {
        await deps.auditLogRepository.record({
            userId: input.userId,
            sweepId: input.sweepId,
            scenarioId: input.scenarioId,
            mlb: input.mlb,
            branch: "pending",
            action: "pending_review",
            reason:
                protection.kind === "product_cost_missing"
                    ? "product_cost_not_found"
                    : "pricing_parameters_not_found",
            request: null,
            response: null,
        });
        return { auto: 0, pending: 1, skip: 0 };
    }
    const pricingResult = protection.pricing;
    const pricingInput: AuditRequestPayload["pricingInput"] = {
        productCost: protection.computeInput.productCost,
        parameters: protection.computeInput.parameters,
        formulaVersion: protection.computeInput.formulaVersion,
    };

    let auto = 0;
    let pending = 0;
    let skip = 0;

    for (const candidate of candidates) {
        const decision = classify(candidate, pricingResult);

        const requestPayload: AuditRequestPayload = {
            candidate,
            pricingInput,
            pricingResult,
            join: decision.payload,
        };

        if (decision.branch === "skip") {
            skip++;
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: input.sweepId,
                scenarioId: input.scenarioId,
                mlb: input.mlb,
                branch: "skip",
                action: "skip_item",
                reason: decision.reason,
                request: requestPayload,
                response: null,
            });
            continue;
        }

        if (decision.branch === "pending") {
            pending++;
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: input.sweepId,
                scenarioId: input.scenarioId,
                mlb: input.mlb,
                branch: "pending",
                action: "pending_review",
                reason: decision.reason,
                request: requestPayload,
                response: null,
            });
            continue;
        }

        // decision.branch === "auto"
        if (decision.payload === undefined) {
            throw new Error(
                `classify() returned "auto" without a payload for candidate ${candidate.id}`,
            );
        }

        // Trava de escrita: automático desligado, parada geral ou limite diário. Lê de novo a
        // cada entrada, para a parada valer na hora, e vira sugestão para aprovação manual.
        const controls = await deps.accountControlsRepository.get(input.userId);
        const doneToday = controls.autoEnabled && !controls.stopAll
            ? await deps.accountControlsRepository.countAutoToday(input.userId)
            : 0;
        const gate = evaluateAutoGate(controls, doneToday);
        if (!gate.allowed) {
            pending++;
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: input.sweepId,
                scenarioId: input.scenarioId,
                mlb: input.mlb,
                branch: "pending",
                action: "pending_review",
                reason: gate.reason,
                request: requestPayload,
                response: null,
            });
            continue;
        }
        try {
            const joinResult = await deps.mlApiClient.joinPromotion(
                accessToken,
                input.mlb,
                decision.payload,
            );
            auto++;
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: input.sweepId,
                scenarioId: input.scenarioId,
                mlb: input.mlb,
                branch: "auto",
                action: "enter_auto",
                reason: decision.reason,
                request: requestPayload,
                response: joinResult,
            });
        } catch (err) {
            if (!(err instanceof MLApiError)) {
                throw err;
            }
            const errorResponse: AuditErrorResponse = {
                error: {
                    message: err.message,
                    status: err.status,
                    mlErrorCode: err.mlErrorCode,
                },
            };
            if (err.mlErrorCode === "ERROR_CREDIBILITY_DISCOUNTED_PRICE") {
                pending++;
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: input.sweepId,
                    scenarioId: input.scenarioId,
                    mlb: input.mlb,
                    branch: "pending",
                    action: "pending_review",
                    reason: "ml_credibility",
                    request: requestPayload,
                    response: errorResponse,
                });
            } else {
                skip++;
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: input.sweepId,
                    scenarioId: input.scenarioId,
                    mlb: input.mlb,
                    branch: "skip",
                    action: "enter_auto_failed",
                    reason: err.message,
                    request: requestPayload,
                    response: errorResponse,
                });
            }
        }
    }

    return { auto, pending, skip };
}
