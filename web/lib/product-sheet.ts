import { parseLocaleNumber } from "@/lib/format";

export interface ParsedProductRow {
    sku: string;
    name?: string;
    /** Cents. */
    cost?: number;
    /** Fraction (11,20 in the sheet → 0.112). */
    taxRate?: number;
    /** The sheet said 0,00 — kept as "not informed" so it can never inflate a profit. */
    zeroCost?: boolean;
}

function split(line: string, delimiter: string): string[] {
    const cells: string[] = [];
    let current = "";
    let quoted = false;
    for (let index = 0; index < line.length; index++) {
        const char = line[index];
        if (quoted) {
            if (char === '"' && line[index + 1] === '"') {
                current += '"';
                index++;
            } else if (char === '"') quoted = false;
            else current += char;
        } else if (char === '"') quoted = true;
        else if (char === delimiter) {
            cells.push(current);
            current = "";
        } else current += char;
    }
    cells.push(current);
    return cells.map((cell) => cell.trim());
}

const HEADERS = {
    sku: ["sku", "código", "codigo", "produto (sku)"],
    name: ["nome", "name", "produto", "descrição", "descricao", "título", "titulo"],
    cost: ["custo", "cost", "custo (r$)", "preço de custo", "preco de custo"],
    tax: ["imposto", "imposto (%)", "tax", "aliquota", "alíquota"],
};

/**
 * Reads a pasted/uploaded SKU sheet (e.g. copied from Mercado Turbo). Needs a header row with
 * at least "sku"; optional "nome", "custo" (R$, pt-BR) and "imposto" (%). Without a header,
 * columns are read as sku;custo;imposto.
 */
export function parseProductSheet(text: string): { rows: ParsedProductRow[]; skipped: number[] } {
    const lines = text.replace(/^﻿/, "").split(/\r?\n/);
    const first = lines.findIndex((line) => line.trim() !== "");
    if (first < 0) return { rows: [], skipped: [] };
    const delimiter = lines[first].includes("\t") ? "\t" : lines[first].split(";").length > 1 ? ";" : ",";
    const header = split(lines[first], delimiter).map((cell) => cell.toLowerCase());
    const find = (names: string[]) => header.findIndex((cell) => names.includes(cell));
    const hasHeader = find(HEADERS.sku) >= 0;
    const index = hasHeader
        ? { sku: find(HEADERS.sku), name: find(HEADERS.name), cost: find(HEADERS.cost), tax: find(HEADERS.tax) }
        : { sku: 0, name: -1, cost: 1, tax: 2 };

    const rows: ParsedProductRow[] = [];
    const skipped: number[] = [];
    for (let lineIndex = hasHeader ? first + 1 : first; lineIndex < lines.length; lineIndex++) {
        if (lines[lineIndex].trim() === "") continue;
        const cells = split(lines[lineIndex], delimiter);
        const sku = cells[index.sku] ?? "";
        if (sku === "") {
            skipped.push(lineIndex + 1);
            continue;
        }
        const row: ParsedProductRow = { sku };
        if (index.name >= 0 && cells[index.name]) row.name = cells[index.name];
        const cost = index.cost >= 0 && cells[index.cost] ? parseLocaleNumber(cells[index.cost]) : null;
        if (cost !== null && cost > 0) row.cost = Math.round(cost * 100);
        else if (cost === 0) row.zeroCost = true;
        const tax = index.tax >= 0 && cells[index.tax] ? parseLocaleNumber(cells[index.tax]) : null;
        if (tax !== null && tax >= 0 && tax < 100) row.taxRate = Math.round(tax * 100) / 10000;
        rows.push(row);
    }
    return { rows, skipped };
}
