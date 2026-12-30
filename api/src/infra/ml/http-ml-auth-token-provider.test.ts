import { afterEach, describe, expect, it, vi } from "vitest";
import type { MlAccount } from "../../core/ports/ml-account-repository.js";
import { HttpMLAuthTokenProvider } from "./http-ml-auth-token-provider.js";

const expired = (): MlAccount => ({
    userId: "u", mlUserId: "1", nickname: null, credentialId: "c", accessToken: "old", refreshToken: "r1",
    expiresAt: new Date(Date.now() - 1000), salesSyncedThrough: null,
});

function setup() {
    let account = expired();
    const updateTokens = vi.fn(async (_u: string, tokens: { accessToken: string; refreshToken: string; expiresAt: Date }) => {
        account = { ...account, ...tokens };
    });
    // Trava simulada: executa uma de cada vez, como o advisory lock do banco.
    let chain: Promise<unknown> = Promise.resolve();
    const withRefreshLock = vi.fn(<T>(_u: string, _m: string, fn: () => Promise<T>) => {
        const next = chain.then(fn, fn);
        chain = next.catch(() => undefined);
        return next;
    });
    const repo = { getAccount: async () => account, updateTokens, withRefreshLock };
    const credentials = { getCredential: async () => ({ clientId: "id", clientSecret: "secret" }) };
    const provider = new HttpMLAuthTokenProvider(repo as never, credentials as never, { baseUrl: "https://ml.test" });
    return { provider, updateTokens, withRefreshLock };
}

afterEach(() => vi.unstubAllGlobals());

describe("renovação do token", () => {
    it("duas chamadas ao mesmo tempo renovam UMA vez (refresh_token é de uso único)", async () => {
        const fetchMock = vi.fn(async () => new Response(JSON.stringify({ access_token: "new", refresh_token: "r2", expires_in: 21600 }), { status: 200 }));
        vi.stubGlobal("fetch", fetchMock);
        const { provider, updateTokens } = setup();
        const [a, b] = await Promise.all([provider.getValidAccessToken("u", "1"), provider.getValidAccessToken("u", "1")]);
        expect(a).toBe("new");
        expect(b).toBe("new");
        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(updateTokens).toHaveBeenCalledTimes(1);
    });
    it("outra instância que já renovou: relê sob a trava e não renova de novo", async () => {
        const fetchMock = vi.fn(async () => new Response("{}", { status: 500 }));
        vi.stubGlobal("fetch", fetchMock);
        const { provider } = setup();
        // A 1ª chamada renova; uma 2ª instância (sem estado em memória) chega depois e já encontra token novo.
        fetchMock.mockImplementationOnce(async () => new Response(JSON.stringify({ access_token: "new", refresh_token: "r2", expires_in: 21600 }), { status: 200 }));
        expect(await provider.getValidAccessToken("u", "1")).toBe("new");
        expect(await provider.getValidAccessToken("u", "1")).toBe("new");
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
    it("falha de rede ao descobrir o dono do anúncio não é guardada para sempre", async () => {
        const calls: string[] = [];
        vi.stubGlobal("fetch", vi.fn(async (url: string) => {
            calls.push(url);
            // 1ª tentativa: rede cai (leitura repete até 3 vezes, então falha todas); depois responde.
            if (calls.length <= 4) throw new Error("rede");
            return new Response(JSON.stringify({ seller_id: 1 }), { status: 200 });
        }));
        const account: MlAccount = { ...expired(), expiresAt: new Date(Date.now() + 3_600_000), accessToken: "ok" };
        const repo = { getAccount: async () => account, updateTokens: vi.fn() };
        const provider = new HttpMLAuthTokenProvider(repo as never, { getCredential: async () => null } as never, { baseUrl: "https://ml.test" });
        await provider.getAccessTokenForItem("u", "MLB9"); // falhou ao descobrir: cai na conta principal
        const before = calls.length;
        await provider.getAccessTokenForItem("u", "MLB9"); // tenta de novo (não ficou "sem dono")
        expect(calls.length).toBeGreaterThan(before);
    });
});
