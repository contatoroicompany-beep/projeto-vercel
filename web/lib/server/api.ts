import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ApiClientError, getMlItems, type ApiClientConfig, type MlListing } from "@/lib/api-client";
import { ML_ITEMS_MAX_PAGE } from "@/lib/ml-items/pagination";

/** Session-bound backend config for server components and actions; sends to /login without one. */
export async function requireApiConfig(): Promise<ApiClientConfig> {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
        redirect("/login");
    }
    return { baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token };
}

export async function getSessionEmail(): Promise<string | null> {
    const supabase = await createClient();
    const {
        data: { user },
    } = await supabase.auth.getUser();
    return user?.email ?? null;
}

/** Runs a backend call, turning an expired session (401) into a redirect to /login. */
export async function withSession<T>(call: (config: ApiClientConfig) => Promise<T>): Promise<T> {
    const config = await requireApiConfig();
    try {
        return await call(config);
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        throw error;
    }
}

/** Resolves to null instead of throwing, for optional page sections that shouldn't break the page. */
export async function settle<T>(promise: Promise<T>): Promise<T | null> {
    try {
        return await promise;
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        return null;
    }
}

export type ListingsLoad =
    | { status: "ok"; listings: MlListing[]; unavailable: number; total: number }
    | { status: "not_linked" }
    | { status: "upstream_error" };

/**
 * Every active listing (ML's search caps at 1000 = 20 pages of 50), fetched a few pages at a
 * time to stay polite with ML's rate limit. Used where the seller picks from the full catalog.
 */
export async function loadAllListings(config: ApiClientConfig): Promise<ListingsLoad> {
    try {
        const first = await getMlItems(config, 1);
        const pageCount = Math.min(Math.ceil(first.total / first.pageSize), ML_ITEMS_MAX_PAGE);
        const pages = [first];
        const remaining = Array.from({ length: Math.max(0, pageCount - 1) }, (_, index) => index + 2);
        for (let start = 0; start < remaining.length; start += 4) {
            const batch = remaining.slice(start, start + 4);
            pages.push(...(await Promise.all(batch.map((page) => getMlItems(config, page)))));
        }
        const listings: MlListing[] = [];
        let unavailable = 0;
        for (const page of pages) {
            for (const entry of page.listings) {
                if (entry.status === "ok") listings.push(entry.listing);
                else unavailable++;
            }
        }
        return { status: "ok", listings, unavailable, total: first.total };
    } catch (error) {
        if (error instanceof ApiClientError) {
            if (error.status === 401) redirect("/login");
            if (error.status === 409) return { status: "not_linked" };
            if (error.status === 502) return { status: "upstream_error" };
        }
        throw error;
    }
}
