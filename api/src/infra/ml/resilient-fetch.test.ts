import { describe, expect, it, vi } from "vitest";
import { resilientFetch } from "./resilient-fetch.js";

const res = (status: number, headers: Record<string, string> = {}) => new Response("{}", { status, headers });
const opts = (fetchImpl: typeof fetch) => ({ fetchImpl, sleep: vi.fn(async () => undefined), random: () => 0.5 });

describe("resilientFetch", () => {
    it("repete GET em 503 até dar certo", async () => {
        const f = vi.fn().mockResolvedValueOnce(res(503)).mockResolvedValueOnce(res(200));
        const o = opts(f as unknown as typeof fetch);
        const r = await resilientFetch("https://x", {}, o);
        expect(r.status).toBe(200);
        expect(f).toHaveBeenCalledTimes(2);
        expect(o.sleep).toHaveBeenCalledTimes(1);
    });
    it("respeita Retry-After no 429", async () => {
        const f = vi.fn().mockResolvedValueOnce(res(429, { "retry-after": "2" })).mockResolvedValueOnce(res(200));
        const o = opts(f as unknown as typeof fetch);
        await resilientFetch("https://x", { method: "POST" }, o);
        expect(o.sleep).toHaveBeenCalledWith(2000);
    });
    it("NÃO repete escrita depois de 5xx (pode ter sido gravada)", async () => {
        const f = vi.fn().mockResolvedValue(res(502));
        const r = await resilientFetch("https://x", { method: "POST" }, opts(f as unknown as typeof fetch));
        expect(r.status).toBe(502);
        expect(f).toHaveBeenCalledTimes(1);
    });
    it("NÃO repete escrita depois de queda de rede", async () => {
        const f = vi.fn().mockRejectedValue(new Error("reset"));
        await expect(resilientFetch("https://x", { method: "DELETE" }, opts(f as unknown as typeof fetch))).rejects.toThrow("reset");
        expect(f).toHaveBeenCalledTimes(1);
    });
    it("desiste depois do máximo de tentativas e devolve o último 429", async () => {
        const f = vi.fn().mockResolvedValue(res(429));
        const r = await resilientFetch("https://x", {}, { ...opts(f as unknown as typeof fetch), maxRetries: 2 });
        expect(r.status).toBe(429);
        expect(f).toHaveBeenCalledTimes(3);
    });
    it("passa limite de tempo para o fetch", async () => {
        const f = vi.fn().mockResolvedValue(res(200));
        await resilientFetch("https://x", {}, opts(f as unknown as typeof fetch));
        expect((f.mock.calls[0]![1] as RequestInit).signal).toBeInstanceOf(AbortSignal);
    });
});
