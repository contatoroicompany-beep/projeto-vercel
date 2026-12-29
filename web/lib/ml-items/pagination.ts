/** Mirrors the API's ACTIVE_LISTINGS_MAX_PAGE: ML's plain search stops at offset 1000. */
export const ML_ITEMS_MAX_PAGE = 20;

export function parsePageParam(value: string | undefined): number {
    const page = Number(value);
    if (!Number.isInteger(page) || page < 1) {
        return 1;
    }
    return Math.min(page, ML_ITEMS_MAX_PAGE);
}

export function pageRangeLabel(page: number, pageSize: number, total: number): string | null {
    const start = (page - 1) * pageSize + 1;
    if (start > total) {
        return null;
    }
    const end = Math.min(page * pageSize, total);
    return `${start}–${end} de ${total}`;
}

export function hasNextPage(page: number, pageSize: number, total: number): boolean {
    return page * pageSize < total && page < ML_ITEMS_MAX_PAGE;
}
