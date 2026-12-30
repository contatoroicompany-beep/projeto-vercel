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

/** Alta máxima de preço numa entrada automática (seção 9.1). */
const MAX_PRICE_RISE = 0.2;
/** Sem troca automática nos últimos 7 dias no mesmo anúncio. */
const RECENT_CHANGE_DAYS = 7;

const JOINED_STATUSES = new Set(["started", "pending", "programmed"]);

/** Relê as propostas do anúncio e confere que a promoção aparece como entrada de verdade. */
async function confirmJoined(
    deps: ActOnProductDeps,
    accessToken: string,
    mlb: string,
    join: JoinPromotionInput,
): Promise<boolean> {
    const after = await deps.mlApiClient.getPromotionCandidates(accessToken, mlb);
    return after.some(
        (candidate) =>
            (candidate.id === join.promotionId || ("refId" in candidate && candidate.refId === join.promotionId)) &&
            JOINED_STATUSES.has(candidate.status),
    );
}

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
    let enteredPriceThisRun = false;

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

        const holdForApproval = async (reason: string) => {
            pending++;
            await deps.auditLogRepository.record({
                userId: input.userId,
                sweepId: input.sweepId,
                scenarioId: input.scenarioId,
                mlb: input.mlb,
                branch: "pending",
                action: "pending_review",
                reason,
                request: requestPayload,
                response: null,
            });
        };

        // Condições da entrada automática (seção 9.1 do prompt), antes de gastar uma vaga do dia.
        if (decision.payload.kind === "price") {
            if (enteredPriceThisRun) {
                // A 2ª proposta seria avaliada com o preço antigo: no máximo uma de preço por rodada.
                await holdForApproval("one_price_promotion_per_run");
                continue;
            }
            if (decision.payload.dealPrice > Math.floor(item.price * (1 + MAX_PRICE_RISE))) {
                await holdForApproval("price_rise_above_cap");
                continue;
            }
        }
        if (await deps.auditLogRepository.hasRecentChange(input.userId, input.mlb, RECENT_CHANGE_DAYS)) {
            await holdForApproval("changed_in_last_7_days");
            continue;
        }

        // Trava de escrita: reserva atômica de uma vaga (automático ligado, sem parada geral, abaixo
        // do limite). Lê o estado a cada entrada, então a parada vale na hora.
        const gate = await deps.accountControlsRepository.reserveAuto(input.userId);
        if (!gate.allowed) {
            await holdForApproval(gate.reason);
            continue;
        }
        try {
            const joinResult = await deps.mlApiClient.joinPromotion(accessToken, input.mlb, decision.payload);

            // Escrita conferida: relê no Mercado Livre e só então marca como aplicada. Falha ao reler
            // NÃO devolve a vaga (a entrada já aconteceu): vira "não confirmado" para uma pessoa conferir.
            let confirmed = false;
            try {
                confirmed = await confirmJoined(deps, accessToken, input.mlb, decision.payload);
            } catch (error) {
                if (!(error instanceof MLApiError)) throw error;
            }
            if (!confirmed) {
                // A vaga fica gasta (a entrada pode ter acontecido). Pessoa confere. Como o preço
                // pode ter mudado, nenhuma outra promoção de preço entra nesta rodada.
                if (decision.payload.kind === "price") enteredPriceThisRun = true;
                pending++;
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: input.sweepId,
                    scenarioId: input.scenarioId,
                    mlb: input.mlb,
                    branch: "pending",
                    action: "pending_review",
                    reason: "join_not_confirmed",
                    request: requestPayload,
                    response: joinResult,
                });
                continue;
            }

            auto++;
            if (decision.payload.kind === "price") enteredPriceThisRun = true;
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
                // Não sabemos se entrou (queda de rede, tempo esgotado): a vaga fica gasta, o desfecho
                // desconhecido fica registrado (vale para a regra de 7 dias) e o erro sobe.
                await deps.auditLogRepository.record({
                    userId: input.userId,
                    sweepId: input.sweepId,
                    scenarioId: input.scenarioId,
                    mlb: input.mlb,
                    branch: "pending",
                    action: "pending_review",
                    reason: "join_outcome_unknown",
                    request: requestPayload,
                    response: { error: { message: err instanceof Error ? err.message : String(err) } },
                });
                throw err;
            }
            // O Mercado Livre recusou: nada entrou, devolve a vaga.
            await deps.accountControlsRepository.releaseAuto(input.userId);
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
