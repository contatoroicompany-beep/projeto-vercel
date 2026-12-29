import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { ApiClientError, getSweepRuns, processSweep } from "@/lib/api-client";

// One batch can take up to ~40 s on the API; give the proxy room on serverless hosts.
export const maxDuration = 60;

async function backendConfig() {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    return session ? { baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token } : null;
}

function failure(error: unknown) {
    const status = error instanceof ApiClientError ? error.status : 500;
    return NextResponse.json({ error: "sweep_status_unavailable" }, { status: status === 401 ? 401 : 502 });
}

/** Latest sweep run of the signed-in user — a thin, session-bound proxy. */
export async function GET() {
    const config = await backendConfig();
    if (!config) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    try {
        const runs = await getSweepRuns(config, 1);
        return NextResponse.json(runs[0] ?? null, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        return failure(error);
    }
}

/**
 * Processes one batch of the running sweep, then returns the updated run. The Central de
 * Automação calls this in a loop while a sweep is open, which is what moves it forward.
 */
export async function POST() {
    const config = await backendConfig();
    if (!config) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    try {
        await processSweep(config);
        const runs = await getSweepRuns(config, 1);
        return NextResponse.json(runs[0] ?? null, { headers: { "Cache-Control": "no-store" } });
    } catch (error) {
        return failure(error);
    }
}
