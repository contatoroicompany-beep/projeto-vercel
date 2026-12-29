import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/** Streams the official ML shipping label for printing (PDF, or ZPL zip for thermal printers). */
export async function GET(request: Request, { params }: { params: Promise<{ shipmentId: string }> }) {
    const { shipmentId } = await params;
    if (!/^\d{5,25}$/.test(shipmentId)) {
        return NextResponse.json({ error: "invalid_shipment" }, { status: 400 });
    }
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();
    if (!session) {
        return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
    }
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "zpl2" ? "zpl2" : "pdf";
    // The account that sold the shipment: the label must be fetched with its token.
    const mlUserId = url.searchParams.get("mlUserId");
    const account = mlUserId && /^\d{1,25}$/.test(mlUserId) ? `&mlUserId=${mlUserId}` : "";
    const upstream = await fetch(`${process.env.BACKEND_API_URL}/picking/label/${shipmentId}?format=${format}${account}`, {
        headers: { Authorization: `Bearer ${session.access_token}` },
        cache: "no-store",
    });
    if (!upstream.ok) {
        return NextResponse.json({ error: "label_unavailable" }, { status: upstream.status === 401 ? 401 : 502 });
    }
    return new NextResponse(upstream.body, {
        headers: {
            "Content-Type": upstream.headers.get("content-type") ?? "application/pdf",
            "Content-Disposition": upstream.headers.get("content-disposition") ?? "inline",
            "Cache-Control": "no-store",
        },
    });
}
