import type { AdsDayRow } from "./ads.js";

export interface RowChange {
    before: AdsDayRow;
    after: AdsDayRow;
    fields: (keyof AdsDayRow)[];
}

export interface ImportPlan {
    created: AdsDayRow[];
    changed: RowChange[];
    unchanged: number;
    /** Chaves (dia|anúncio) repetidas no arquivo: vale a última linha, e a repetição é avisada. */
    duplicates: string[];
}

const COMPARED: (keyof AdsDayRow)[] = [
    "campaign", "roasTarget", "paused", "keyword", "page", "position",
    "investCents", "revenueCents", "unitsAds", "unitsOrganic", "marginCents", "note", "isPartial",
];

export const rowKey = (row: Pick<AdsDayRow, "day" | "adKey">) => `${row.day}|${row.adKey}`;

/** Compara o arquivo com o que já está guardado. Importar o mesmo arquivo duas vezes não muda nada. */
export function planImport(existing: Map<string, AdsDayRow>, incoming: AdsDayRow[]): ImportPlan {
    const last = new Map<string, AdsDayRow>();
    const duplicates: string[] = [];
    for (const row of incoming) {
        const key = rowKey(row);
        if (last.has(key)) duplicates.push(key);
        last.set(key, row);
    }
    const created: AdsDayRow[] = [];
    const changed: RowChange[] = [];
    let unchanged = 0;
    for (const [key, after] of last) {
        const before = existing.get(key);
        if (!before) {
            created.push(after);
            continue;
        }
        const fields = COMPARED.filter((field) => before[field] !== after[field]);
        if (fields.length === 0) unchanged++;
        else changed.push({ before, after, fields });
    }
    return { created, changed, unchanged, duplicates };
}

/** Falhas que impedem uma linha de ser gravada. A linha inválida é listada, nunca "corrigida" em silêncio. */
export function validateRow(row: AdsDayRow): string | null {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(row.day)) return "data inválida";
    if (!row.adKey.trim()) return "anúncio vazio";
    if (!Number.isInteger(row.investCents) || row.investCents < 0) return "investimento inválido";
    if (!Number.isInteger(row.revenueCents) || row.revenueCents < 0) return "faturamento inválido";
    if (!Number.isInteger(row.unitsAds) || row.unitsAds < 0) return "unidades inválidas";
    return null;
}
