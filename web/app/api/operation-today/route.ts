import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ApiClientError, getOperationToday } from "@/lib/api-client";

// The pending count reads the ML order queue, which can take several seconds.
export const maxDuration = 60;

/** Today's warehouse status of the signed-in user — a thin, session-bound proxy, polled by the maquete. */
export async function GET() {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (!session) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    try {
        const today = await getOperationToday({ baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token });
        return NextResponse.json(today, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        const status = error instanceof ApiClientError && error.status === 401 ? 401 : 502;
        return NextResponse.json({ error: "operation_today_unavailable" }, { status });
    }
}
