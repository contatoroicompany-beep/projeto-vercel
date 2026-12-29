import { redirect } from "next/navigation";

/** Per-listing costs moved into each listing's sheet (composition + extra cost). */
export default async function CostsPage({ searchParams }: { searchParams: Promise<{ mlb?: string }> }) {
    const { mlb } = await searchParams;
    redirect(mlb ? `/listing-sheets?mlb=${encodeURIComponent(mlb)}` : "/listing-sheets");
}
