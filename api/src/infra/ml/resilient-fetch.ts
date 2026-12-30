/**
 * fetch com limite de tempo e nova tentativa para o Mercado Livre.
 * - Timeout por chamada (padrão 15 s).
 * - Repete em 429 e 5xx e em erro de rede: GET sempre; escrita (POST/PUT/DELETE) só em 429,
 *   quando o Mercado Livre garante que nada foi processado. Nunca repete escrita depois de
 *   5xx ou queda de rede, porque a escrita pode ter sido feita.
 * - Respeita Retry-After; senão espera 400 ms × 2^tentativa, com variação.
 */
export interface ResilientFetchOptions {
    timeoutMs?: number;
    maxRetries?: number;
    sleep?: (ms: number) => Promise<void>;
    random?: () => number;
    fetchImpl?: typeof fetch;
}

const DEFAULT_TIMEOUT_MS = 15_000;
const DEFAULT_RETRIES = 3;
const MAX_WAIT_MS = 10_000;

function retryAfterMs(response: Response): number | null {
    const raw = response.headers.get("retry-after");
    if (!raw) return null;
    const seconds = Number(raw);
    if (Number.isFinite(seconds) && seconds >= 0) return Math.min(seconds * 1000, MAX_WAIT_MS);
    const date = Date.parse(raw);
    return Number.isNaN(date) ? null : Math.min(Math.max(date - Date.now(), 0), MAX_WAIT_MS);
}

export async function resilientFetch(
    input: string | URL,
    init: RequestInit = {},
    options: ResilientFetchOptions = {},
): Promise<Response> {
    const doFetch = options.fetchImpl ?? fetch;
    const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    const random = options.random ?? Math.random;
    const maxRetries = options.maxRetries ?? DEFAULT_RETRIES;
    const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const isRead = (init.method ?? "GET").toUpperCase() === "GET";

    for (let attempt = 0; ; attempt++) {
        const backoff = Math.min(400 * 2 ** attempt, MAX_WAIT_MS) * (0.75 + random() * 0.5);
        let response: Response;
        try {
            response = await doFetch(input, { ...init, signal: AbortSignal.timeout(timeoutMs) });
        } catch (error) {
            // Queda de rede ou timeout: só leitura pode repetir.
            if (!isRead || attempt >= maxRetries) throw error;
            await sleep(backoff);
            continue;
        }
        const retryable = response.status === 429 || (isRead && response.status >= 500 && response.status <= 599);
        if (!retryable || attempt >= maxRetries) return response;
        await sleep(retryAfterMs(response) ?? backoff);
    }
}
