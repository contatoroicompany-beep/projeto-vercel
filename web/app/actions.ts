"use server";

import { redirect } from "next/navigation";
import { endSession } from "@/lib/auth/end-session";
import { createClient } from "@/lib/supabase/server";

export async function signOut(): Promise<void> {
    const supabase = await createClient();
    await endSession(supabase);

    redirect("/login");
}
