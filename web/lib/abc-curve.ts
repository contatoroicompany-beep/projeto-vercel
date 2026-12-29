/**
 * ABC curve by revenue: "A" = the best sellers that together make up the first 80% of revenue.
 * Same cut the seller's spreadsheet used. Expects listings with their revenue in cents.
 */
export function curveA(listings: { mlb: string; revenue: number }[], share = 0.8): string[] {
    const sorted = listings.filter((listing) => listing.revenue > 0).sort((a, b) => b.revenue - a.revenue);
    const total = sorted.reduce((sum, listing) => sum + listing.revenue, 0);
    const picked: string[] = [];
    let running = 0;
    for (const listing of sorted) {
        if (running >= total * share) break;
        picked.push(listing.mlb);
        running += listing.revenue;
    }
    return picked;
}
