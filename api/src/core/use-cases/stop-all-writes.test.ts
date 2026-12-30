import { describe, expect, it, vi } from "vitest";
import { DEFAULT_CONTROLS } from "../domain/auto-gate.js";
import { OperationStoppedError } from "../domain/errors.js";
import { bulkExitConfirm } from "./bulk-exit-confirm.js";
import { applyListingCopy } from "./listing-copy.js";

const stopped = { get: async () => ({ ...DEFAULT_CONTROLS, stopAll: true }) };
const running = { get: async () => ({ ...DEFAULT_CONTROLS, stopAll: false }) };

describe("parada geral vale para toda escrita na conta", () => {
    it("saída em lote não chama o Mercado Livre durante a parada", async () => {
        const leavePromotion = vi.fn();
        const getPromotionCandidates = vi.fn();
        const deps = {
            mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
            mlApiClient: { leavePromotion, getPromotionCandidates },
            auditLogRepository: { record: vi.fn() },
            accountControlsRepository: stopped,
        };
        await expect(bulkExitConfirm({ userId: "u", mlbs: ["MLB1"] }, deps as never)).rejects.toBeInstanceOf(OperationStoppedError);
        expect(getPromotionCandidates).not.toHaveBeenCalled();
        expect(leavePromotion).not.toHaveBeenCalled();
    });
    it("aplicar título e descrição não escreve durante a parada", async () => {
        const updateListing = vi.fn();
        const deps = {
            mlAccountRepository: { listAccounts: async () => [{ mlUserId: "1" }] },
            mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
            mlListingContentClient: { getListingContent: async () => ({ sellerId: "1" }), updateListing, updateDescription: vi.fn() },
            accountControlsRepository: stopped,
            auditLogRepository: { record: vi.fn() },
        };
        await expect(applyListingCopy(deps as never, "u", "MLB1", { title: "novo" })).rejects.toBeInstanceOf(OperationStoppedError);
        expect(updateListing).not.toHaveBeenCalled();
    });
    it("fora da parada, aplicar grava e deixa auditoria", async () => {
        const record = vi.fn();
        const deps = {
            mlAccountRepository: { listAccounts: async () => [{ mlUserId: "1" }] },
            mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
            mlListingContentClient: { getListingContent: async () => ({ sellerId: "1" }), updateListing: vi.fn(async () => undefined), updateDescription: vi.fn() },
            accountControlsRepository: running,
            auditLogRepository: { record },
        };
        const result = await applyListingCopy(deps as never, "u", "MLB1", { title: "novo" });
        expect(result.title.status).toBe("applied");
        expect(record).toHaveBeenCalledTimes(1);
        expect(record.mock.calls[0]![0]).toMatchObject({ action: "copy_applied", mlb: "MLB1" });
    });
});

describe("parada geral no meio do lote", () => {
    it("saída em lote para no anúncio seguinte quando a parada é ligada durante o laço", async () => {
        let calls = 0;
        const controls = { get: async () => ({ ...DEFAULT_CONTROLS, stopAll: ++calls > 2 }) }; // livre no início e no 1º anúncio; parada depois
        const leavePromotion = vi.fn(async () => undefined);
        const deps = {
            mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
            mlApiClient: {
                getPromotionCandidates: async () => [{ kind: "price", type: "SELLER_CAMPAIGN", status: "started", id: "P", originalPrice: 1 }],
                leavePromotion,
            },
            auditLogRepository: { record: vi.fn() },
            accountControlsRepository: controls,
        };
        await expect(bulkExitConfirm({ userId: "u", mlbs: ["MLB1", "MLB2", "MLB3"] }, deps as never)).rejects.toBeInstanceOf(OperationStoppedError);
        expect(leavePromotion).toHaveBeenCalledTimes(1); // só o primeiro anúncio saiu
    });
});
