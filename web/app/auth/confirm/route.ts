import { redirect } from "next/navigation";
import type { NextRequest } from "next/server";
import { confirmEmail } from "@/lib/auth/confirm-email";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest): Promise<never> {
    const supabase = await createClient();
    const outcome = await confirmEmail(supabase, request.nextUrl.searchParams);

    redirect(outcome === "confirmed" ? "/dashboard" : "/login?reason=link_invalid");
}
