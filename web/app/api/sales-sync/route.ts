import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ApiClientError, syncSalesChunk } from "@/lib/api-client";

// One chunk can run ~35 s on the API.
export const maxDuration = 60;

/** Runs one chunk of the sales-history import. The painel calls it in a loop until `done`. */
export async function POST(request: Request) {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
        return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    }
    try {
        const body = (await request.json().catch(() => ({}))) as { restart?: unknown };
        const result = await syncSalesChunk(
            { baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token },
            body.restart === true,
        );
        return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        if (error instanceof ApiClientError) {
            if (error.status === 403) return NextResponse.json({ error: "orders_permission_missing" }, { status: 403 });
            if (error.status === 409) return NextResponse.json({ error: "ml_account_not_linked" }, { status: 409 });
            if (error.status === 401) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
        }
        return NextResponse.json({ error: "sync_failed" }, { status: 502 });
    }
}
