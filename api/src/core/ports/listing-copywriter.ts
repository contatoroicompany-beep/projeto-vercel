import type { CategoryAttribute, ListingContent } from "./ml-listing-content-client.js";

/** What the AI proposes for a listing. Every change carries its reason; nothing is applied by itself. */
export interface ListingCopySuggestion {
    title: { suggested: string; reason: string } | null;
    description: { suggested: string; reason: string } | null;
    attributes: { id: string; name: string; current: string | null; suggested: string; reason: string; confidence: "alta" | "media" | "baixa" }[];
    /** Things the seller should check or fix that the AI can't (photos, policy risks, data it couldn't confirm). */
    warnings: string[];
}

export interface CopywriterResult {
    suggestion: ListingCopySuggestion;
    usage: { inputTokens: number; outputTokens: number };
}

export interface ListingCopywriter {
    suggest(input: {
        listing: ListingContent;
        categoryAttributes: CategoryAttribute[];
        /** The seller's own instruction, e.g. "foque em academia em casa". */
        goal: string | null;
    }): Promise<CopywriterResult>;
}
