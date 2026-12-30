import { describe, expect, it, vi } from "vitest";
import { MLApiError } from "../domain/errors.js";
import { syncSales, type SyncSalesDeps } from "./sync-sales.js";

function build(cost: number | null | "erro") {
    const setShipmentFreight = vi.fn(async () => undefined);
    const base: Record<string, unknown> = {
        upsertOrderLines: async () => undefined,
        countShipmentsToPrice: async () => 1,
        listShipmentsToPrice: async () => [{ shipmentId: "s1", units: 2, mlUserId: "1" }],
        setShipmentFreight,
        listUncachedCategoryIds: async () => [],
    };
    // Qualquer outro método do repositório vira uma função assíncrona vazia.
    const salesRepository = new Proxy(base, { get: (t, k) => t[k as string] ?? (async () => undefined) });
    const deps = {
        mlAccountRepository: {
            listAccounts: async () => [{ mlUserId: "1", salesSyncedThrough: null }],
            setSalesSyncedThrough: async () => undefined,
        },
        mlAuthTokenProvider: { getValidAccessToken: async () => "t" },
        mlOrdersClient: {
            searchOrders: async () => ({ orders: [], total: 0 }),
            getShipmentSellerCost: async () => {
                if (cost === "erro") throw new MLApiError("500", 500, "-");
                return cost;
            },
            getCategoryPath: async () => [],
        },
        salesRepository,
    } as unknown as SyncSalesDeps;
    return { deps, setShipmentFreight };
}

describe("frete das vendas", () => {
    it("erro do Mercado Livre NÃO grava frete R$ 0: o envio fica sem frete e entra em 'falta frete'", async () => {
        const { deps, setShipmentFreight } = build("erro");
        await syncSales(deps, "u", { timeBudgetMs: 5000 });
        expect(setShipmentFreight).not.toHaveBeenCalled();
    });
    it("custo desconhecido (null) também não vira R$ 0", async () => {
        const { deps, setShipmentFreight } = build(null);
        await syncSales(deps, "u", { timeBudgetMs: 5000 });
        expect(setShipmentFreight).not.toHaveBeenCalled();
    });
    it("envio sem preço fica visível como pendente, mas não impede concluir o resto", async () => {
        const { deps } = build(null);
        const result = await syncSales(deps, "u", { timeBudgetMs: 5000 });
        expect(result.freightPending).toBe(1);
        expect(result.done).toBe(true);
    });
    it("custo real é dividido pelas unidades do envio", async () => {
        const { deps, setShipmentFreight } = build(1000);
        await syncSales(deps, "u", { timeBudgetMs: 5000 });
        expect(setShipmentFreight).toHaveBeenCalledWith("u", "s1", 500);
    });
});
