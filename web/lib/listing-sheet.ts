import type { ListingSheetPatch, SheetField } from "@/lib/api-client";
import { parseLocaleNumber } from "@/lib/format";

export const LISTING_TYPES: Record<string, string> = {
    gold_special: "Clássico",
    gold_pro: "Premium",
    free: "Grátis",
};

export function listingTypeLabel(type: string | null): string {
    return type ? (LISTING_TYPES[type] ?? type) : "—";
}

export const MISSING_LABELS: Record<SheetField, string> = {
    cost: "custo",
    freight: "frete",
    commission: "comissão",
    tax: "imposto",
    floor_margin: "margem mínima",
    target_margin: "margem alvo",
};

/** "falta imposto e margem mínima". */
export function describeMissing(missing: SheetField[]): string {
    const labels = missing.map((field) => MISSING_LABELS[field]);
    if (labels.length <= 1) return labels.join("");
    return `${labels.slice(0, -1).join(", ")} e ${labels.at(-1)}`;
}

/** "8" / "8,5" / "8,5%" → 0.085; "" → undefined (field left as is); invalid → null. */
export function percentField(raw: string): number | undefined | null {
    if (raw.trim() === "") return undefined;
    const value = parseLocaleNumber(raw);
    if (value === null || value < 0 || value >= 100) return null;
    return Math.round(value * 100) / 10000;
}

/** "2,50" / "R$ 2,50" → 250 cents; "" → undefined; invalid → null. */
export function moneyField(raw: string): number | undefined | null {
    if (raw.trim() === "") return undefined;
    const value = parseLocaleNumber(raw);
    if (value === null || value < 0) return null;
    return Math.round(value * 100);
}

const MLB_PATTERN = /^MLB\d+$/;
const HEADER_ALIASES: Record<string, keyof ListingSheetPatch | "mlb"> = {
    mlb: "mlb",
    anuncio: "mlb",
    "anúncio": "mlb",
    imposto: "taxRate",
    margem_min: "floorMarginPct",
    margem_minima: "floorMarginPct",
    "margem_mínima": "floorMarginPct",
    margem_alvo: "targetMarginPct",
    custo_extra: "extraCost",
    embalagem: "extraCost",
    frete: "freightOverride",
};

export interface SheetImportResult {
    rows: ({ mlb: string } & ListingSheetPatch)[];
    /** 1-based line numbers that were left out. */
    skipped: number[];
}

/**
 * Parses a sheet like "MLB;IMPOSTO;MARGEM_MIN;MARGEM_ALVO;CUSTO_EXTRA" (`;`, `,` or tab).
 * Percent columns take "8" or "8,5%"; empty cells leave that value untouched.
 */
export function parseSheetImport(text: string): SheetImportResult {
    const lines = text.replace(/^﻿/, "").split(/\r?\n/).filter((line) => line.trim() !== "");
    if (lines.length === 0) return { rows: [], skipped: [] };
    const separator = lines[0]!.includes(";") ? ";" : lines[0]!.includes("\t") ? "\t" : ",";
    const header = lines[0]!.split(separator).map((cell) =>
        cell.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s.]+/g, "_"),
    );
    const columns = header.map((name) => HEADER_ALIASES[name] ?? null);
    const mlbColumn = columns.indexOf("mlb");
    if (mlbColumn === -1) return { rows: [], skipped: lines.map((_, index) => index + 1) };

    const rows: SheetImportResult["rows"] = [];
    const skipped: number[] = [];
    lines.slice(1).forEach((line, index) => {
        const cells = line.split(separator);
        const mlb = (cells[mlbColumn] ?? "").trim().toUpperCase().replace(/[\s-]/g, "");
        if (!MLB_PATTERN.test(mlb)) {
            skipped.push(index + 2);
            return;
        }
        const row: { mlb: string } & ListingSheetPatch = { mlb };
        let invalid = false;
        columns.forEach((column, position) => {
            if (column === null || column === "mlb") return;
            const raw = cells[position] ?? "";
            const value = column === "extraCost" || column === "freightOverride" ? moneyField(raw) : percentField(raw);
            if (value === null) invalid = true;
            else if (value !== undefined) row[column] = value;
        });
        if (invalid || Object.keys(row).length === 1) skipped.push(index + 2);
        else rows.push(row);
    });
    return { rows, skipped };
}
