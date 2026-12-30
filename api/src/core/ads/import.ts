import type { AdsAdjustment, AdsDayRow } from "../domain/ads.js";
import { planImport, rowKey, validateRow, type ImportPlan } from "../domain/ads-import.js";
import type { AdsRepository } from "../ports/ads-repository.js";

export interface ImportInput {
    rows: AdsDayRow[];
    adjustments: AdsAdjustment[];
    filename?: string | null;
}

export interface ImportPreview {
    totalRows: number;
    invalid: { index: number; key: string; reason: string }[];
    created: number;
    changed: number;
    unchanged: number;
    duplicates: string[];
    /** Primeiras mudanças, com o antes e o depois, para o relatório de diferença. */
    changes: { key: string; fields: string[]; before: Partial<AdsDayRow>; after: Partial<AdsDayRow> }[];
    adjustmentsNew: number;
    adjustmentsExisting: number;
    range: { from: string; to: string } | null;
    totals: { investCents: number; revenueCents: number };
}

async function loadExisting(repo: AdsRepository, userId: string, rows: AdsDayRow[]) {
    if (rows.length === 0) return new Map<string, AdsDayRow>();
    const days = rows.map((row) => row.day).sort();
    const existing = await repo.listDaily(userId, days[0]!, days.at(-1)!);
    return new Map(existing.map((row) => [rowKey(row), row]));
}

function split(rows: AdsDayRow[]) {
    const valid: AdsDayRow[] = [];
    const invalid: ImportPreview["invalid"] = [];
    rows.forEach((row, index) => {
        const reason = validateRow(row);
        if (reason) invalid.push({ index, key: `${row.day}|${row.adKey}`, reason });
        else valid.push(row);
    });
    return { valid, invalid };
}

export async function previewImport(repo: AdsRepository, userId: string, input: ImportInput): Promise<{ preview: ImportPreview; plan: ImportPlan; valid: AdsDayRow[] }> {
    const { valid, invalid } = split(input.rows);
    const plan = planImport(await loadExisting(repo, userId, valid), valid);
    const existingCodes = new Set((await repo.listAdjustments(userId)).map((row) => row.code));
    const days = valid.map((row) => row.day).sort();
    const pick = (row: AdsDayRow, fields: string[]) => Object.fromEntries(fields.map((field) => [field, row[field as keyof AdsDayRow]])) as Partial<AdsDayRow>;
    const preview: ImportPreview = {
        totalRows: input.rows.length,
        invalid,
        created: plan.created.length,
        changed: plan.changed.length,
        unchanged: plan.unchanged,
        duplicates: plan.duplicates.slice(0, 20),
        changes: plan.changed.slice(0, 40).map((change) => ({
            key: rowKey(change.after),
            fields: change.fields as string[],
            before: pick(change.before, change.fields as string[]),
            after: pick(change.after, change.fields as string[]),
        })),
        adjustmentsNew: input.adjustments.filter((row) => !existingCodes.has(row.code)).length,
        adjustmentsExisting: input.adjustments.filter((row) => existingCodes.has(row.code)).length,
        range: days.length > 0 ? { from: days[0]!, to: days.at(-1)! } : null,
        totals: {
            investCents: valid.reduce((sum, row) => sum + row.investCents, 0),
            revenueCents: valid.reduce((sum, row) => sum + row.revenueCents, 0),
        },
    };
    return { preview, plan, valid };
}

export async function commitImport(repo: AdsRepository, userId: string, input: ImportInput): Promise<{ importId: string; preview: ImportPreview }> {
    const { preview, plan } = await previewImport(repo, userId, input);
    const importId = await repo.createImport(userId, {
        filename: input.filename ?? null,
        rowsDaily: plan.created.length + plan.changed.length,
        rowsAdjustments: preview.adjustmentsNew,
        summary: { created: preview.created, changed: preview.changed, unchanged: preview.unchanged, invalid: preview.invalid.length, range: preview.range },
    });
    await repo.saveDaily(userId, importId, "import", plan.created, plan.changed.map((change) => change.after));
    await repo.saveAdjustments(userId, importId, input.adjustments);
    return { importId, preview };
}
