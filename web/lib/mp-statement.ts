export interface StatementLine {
    /** "YYYY-MM-DD". */
    releaseDate: string;
    description: string;
    referenceId: string | null;
    /** Signed cents. */
    amount: number;
}

const HEADERS = {
    date: ["release_date", "data", "date", "data de liberação", "data de liberacao", "fecha de liberación", "data da transação", "data da transacao"],
    description: ["transaction_type", "descrição", "descricao", "description", "tipo", "tipo de transação", "detalhe"],
    reference: ["reference_id", "id da operação", "id da operacao", "referência", "referencia", "id", "source_id"],
    amount: ["transaction_net_amount", "net_amount", "valor", "valor líquido", "valor liquido", "amount", "montante"],
};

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

/** "02-09-2026", "02/09/2026", "2026-09-02", "2026-09-02T10:11:12.000-04:00" → "2026-09-02". */
export function parseStatementDate(value: string): string | null {
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;
    const br = value.match(/^(\d{2})[-/](\d{2})[-/](\d{4})/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    return null;
}

/** "1.234,56", "-1234.56", "R$ -12,30" → signed cents. */
export function parseStatementAmount(value: string): number | null {
    const cleaned = value.replace(/\s|R\$/g, "");
    if (cleaned === "") return null;
    const lastComma = cleaned.lastIndexOf(",");
    const lastDot = cleaned.lastIndexOf(".");
    const normalized =
        lastComma > lastDot ? cleaned.replace(/\./g, "").replace(",", ".") : cleaned.replace(/,/g, "");
    const parsed = Number(normalized);
    return Number.isFinite(parsed) ? Math.round(parsed * 100) : null;
}

/**
 * Reads a Mercado Pago statement export (CSV/semicolon, pt-BR or English headers). Lines
 * without a date or amount — balance summaries, blank rows — are skipped and counted.
 */
export function parseMpStatement(text: string): { lines: StatementLine[]; skipped: number; error: string | null } {
    const rows = text.replace(/^﻿/, "").split(/\r?\n/).filter((row) => row.trim() !== "");
    const headerIndex = rows.findIndex((row) => {
        const cells = row.toLowerCase();
        return HEADERS.date.some((name) => cells.includes(name)) && HEADERS.amount.some((name) => cells.includes(name));
    });
    if (headerIndex < 0) {
        return { lines: [], skipped: 0, error: "Não encontrei as colunas de data e valor. Use o extrato em CSV exportado do Mercado Pago." };
    }
    const delimiter = rows[headerIndex].includes(";") ? ";" : rows[headerIndex].includes("\t") ? "\t" : ",";
    const header = split(rows[headerIndex], delimiter).map((cell) => cell.toLowerCase());
    const find = (names: string[]) => header.findIndex((cell) => names.includes(cell));
    const index = { date: find(HEADERS.date), description: find(HEADERS.description), reference: find(HEADERS.reference), amount: find(HEADERS.amount) };
    if (index.date < 0 || index.amount < 0) {
        return { lines: [], skipped: 0, error: "Não encontrei as colunas de data e valor." };
    }

    const lines: StatementLine[] = [];
    let skipped = 0;
    for (const row of rows.slice(headerIndex + 1)) {
        const cells = split(row, delimiter);
        const releaseDate = parseStatementDate(cells[index.date] ?? "");
        const amount = parseStatementAmount(cells[index.amount] ?? "");
        if (!releaseDate || amount === null) {
            skipped++;
            continue;
        }
        lines.push({
            releaseDate,
            description: (index.description >= 0 ? cells[index.description] : "") || "Movimentação",
            referenceId: index.reference >= 0 ? cells[index.reference] || null : null,
            amount,
        });
    }
    return { lines, skipped, error: null };
}
