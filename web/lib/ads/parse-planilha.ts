import ExcelJS from "exceljs";

/** Linha do histórico diário, no formato que a API recebe (dinheiro em centavos inteiros). */
export interface AdsRowPayload {
    day: string;
    adKey: string;
    campaign: string | null;
    roasTarget: number | null;
    paused: boolean;
    keyword: string | null;
    page: number | null;
    position: number | null;
    investCents: number;
    revenueCents: number;
    unitsAds: number;
    unitsOrganic: number | null;
    marginCents: number | null;
    note: string | null;
    isPartial: boolean;
}

export interface AdjustmentPayload {
    code: string;
    day: string | null;
    target: string | null;
    change: string | null;
    hypothesis: string | null;
    expected: string | null;
    rollback: string | null;
    beforeText: string | null;
    reviewOn: string | null;
    afterText: string | null;
    result: string | null;
    learning: string | null;
    status: string | null;
}

export interface ParsedPlanilha {
    rows: AdsRowPayload[];
    adjustments: AdjustmentPayload[];
    /** Avisos para a pessoa ver antes de importar (aba não achada, linhas ignoradas). */
    warnings: string[];
}

const norm = (value: unknown) =>
    String(value ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .replace(/\s+/g, " ")
        .trim();

type Cell = ExcelJS.CellValue;

function plain(value: Cell): unknown {
    if (value === null || value === undefined) return null;
    if (typeof value === "object" && !(value instanceof Date)) {
        const v = value as unknown as Record<string, unknown>;
        if ("result" in v) return plain(v.result as Cell);
        if ("richText" in v && Array.isArray(v.richText)) return (v.richText as { text: string }[]).map((part) => part.text).join("");
        if ("text" in v) return v.text;
        if ("error" in v) return null;
    }
    return value;
}

const text = (value: Cell): string | null => {
    const v = plain(value);
    if (v === null || v === undefined) return null;
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    const s = String(v).trim();
    return s === "" ? null : s;
};

/** "R$ 1,648.60", "R$ 1.648,60", "1648.6", 1648.6, "R$ -" e vazio → centavos (vazio/"-" = 0, só quando `emptyIsZero`). */
export function parseCents(value: Cell, emptyIsZero: boolean): number | null {
    const v = plain(value);
    if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 100) : null;
    if (v === null || v === undefined) return emptyIsZero ? 0 : null;
    let s = String(v).replace(/R\$/gi, "").replace(/\s/g, "").replace(/−/g, "-");
    if (s === "" || s === "-" || s === "–") return emptyIsZero ? 0 : null;
    const negative = s.startsWith("-");
    s = s.replace(/-/g, "");
    const lastDot = s.lastIndexOf(".");
    const lastComma = s.lastIndexOf(",");
    let decimal: "." | "," | null = null;
    if (lastDot >= 0 && lastComma >= 0) decimal = lastDot > lastComma ? "." : ",";
    else if (lastComma >= 0) decimal = s.length - lastComma - 1 <= 2 ? "," : null;
    else if (lastDot >= 0) decimal = s.length - lastDot - 1 <= 2 ? "." : null;
    const digits = decimal ? s.replace(decimal === "." ? /,/g : /\./g, "").replace(decimal, ".") : s.replace(/[.,]/g, "");
    const number = Number(digits);
    if (!Number.isFinite(number)) return null;
    const cents = Math.round(number * 100);
    // Dinheiro do Ads nunca é negativo: sinal negativo vira linha inválida na API, não vira positivo.
    return negative ? -cents : cents;
}

function parseInteger(value: Cell): number | null {
    const v = plain(value);
    if (typeof v === "number") return Number.isFinite(v) ? Math.round(v) : null;
    const s = text(value);
    if (s === null) return null;
    const match = s.match(/-?\d+/);
    return match ? Number(match[0]) : null;
}

function parsePositiveInteger(value: Cell): number | null {
    const n = parseInteger(value);
    return n === null || n <= 0 ? null : n;
}

const MONTHS: Record<string, number> = {
    jan: 1, fev: 2, feb: 2, mar: 3, abr: 4, apr: 4, mai: 5, may: 5, jun: 6, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, out: 10, oct: 10, nov: 11, dez: 12, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, "0");

function parseDay(value: Cell, year: number | null): string | null {
    const v = plain(value);
    if (v instanceof Date) return `${v.getUTCFullYear()}-${pad(v.getUTCMonth() + 1)}-${pad(v.getUTCDate())}`;
    const s = text(value);
    if (!s) return null;
    let m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return `${m[1]}-${m[2]}-${m[3]}`;
    m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (m) return `${m[3]}-${pad(Number(m[2]))}-${pad(Number(m[1]))}`;
    m = s.match(/^(\d{1,2})-([A-Za-z]{3})/);
    if (m && year) {
        const month = MONTHS[m[2]!.toLowerCase()];
        return month ? `${year}-${pad(month)}-${pad(Number(m[1]))}` : null;
    }
    return null;
}

/** "(ROAS 6,25x)" ou "ROAS 4x" no nome da campanha → 6.25 / 4. */
export function roasFromCampaign(campaign: string | null): number | null {
    const match = campaign?.match(/ROAS\s*([\d]+(?:[.,]\d+)?)\s*x/i);
    return match ? Number(match[1]!.replace(",", ".")) : null;
}

function headerMap(row: ExcelJS.Row, rules: Record<string, (header: string) => boolean>): Map<string, number> | null {
    const found = new Map<string, number>();
    row.eachCell({ includeEmpty: false }, (cell, col) => {
        const header = norm(plain(cell.value));
        if (!header) return;
        for (const [name, test] of Object.entries(rules)) {
            if (!found.has(name) && test(header)) found.set(name, col);
        }
    });
    return found;
}

const DAILY_RULES: Record<string, (h: string) => boolean> = {
    day: (h) => h === "data",
    year: (h) => h === "ano",
    ad: (h) => h === "anuncio",
    campaign: (h) => h === "campanha" || h === "tipo de campanha",
    keyword: (h) => h.includes("palavra"),
    page: (h) => h === "pag." || h === "pag" || h === "pagina",
    position: (h) => h === "pos." || h === "pos" || h === "posicao",
    invest: (h) => h.startsWith("investimento"),
    revenue: (h) => h.startsWith("faturamento"),
    unitsAds: (h) => h.includes("unidades") && (h.includes("ads") || h.includes("publicidade")) && !h.includes("sem"),
    unitsOrganic: (h) => h.includes("unidades") && h.includes("sem"),
    margin: (h) => h.startsWith("margem"),
    note: (h) => h.startsWith("anotacao"),
};

const ADJUSTMENT_RULES: Record<string, (h: string) => boolean> = {
    code: (h) => h === "id",
    day: (h) => h === "data",
    target: (h) => h.startsWith("campanha"),
    change: (h) => h.startsWith("ajuste"),
    hypothesis: (h) => h.startsWith("por que"),
    expected: (h) => h.startsWith("o que esperamos"),
    rollback: (h) => h.startsWith("regra de recuo"),
    before: (h) => h.startsWith("antes"),
    reviewOn: (h) => h.startsWith("revisar"),
    after: (h) => h.startsWith("depois"),
    result: (h) => h === "resultado",
    learning: (h) => h.startsWith("aprendizado"),
    status: (h) => h === "status",
};

function findHeader(sheet: ExcelJS.Worksheet, required: string[], rules: Record<string, (h: string) => boolean>): { rowNumber: number; cols: Map<string, number> } | null {
    const limit = Math.min(sheet.rowCount, 80);
    for (let r = 1; r <= limit; r++) {
        const cols = headerMap(sheet.getRow(r), rules);
        if (cols && required.every((name) => cols.has(name))) return { rowNumber: r, cols };
    }
    return null;
}

export async function parsePlanilha(buffer: ArrayBuffer | Buffer): Promise<ParsedPlanilha> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as ArrayBuffer);
    const warnings: string[] = [];
    const rows: AdsRowPayload[] = [];
    const adjustments: AdjustmentPayload[] = [];

    // Histórico diário: a aba consolidada ("Base Diária Chave"), uma linha por dia e anúncio.
    const base = workbook.worksheets.find((sheet) => norm(sheet.name).includes("base diaria"));
    if (!base) {
        warnings.push('Não achei a aba "Base Diária Chave". Sem ela não há histórico diário para importar.');
    } else {
        const header = findHeader(base, ["day", "ad", "invest", "revenue"], DAILY_RULES);
        if (!header) {
            warnings.push('A aba "Base Diária Chave" não tem as colunas Data, Anúncio, Investimento e Faturamento.');
        } else {
            let skipped = 0;
            for (let r = header.rowNumber + 1; r <= base.rowCount; r++) {
                const row = base.getRow(r);
                const get = (name: string) => (header.cols.has(name) ? row.getCell(header.cols.get(name)!).value : null);
                const adKey = text(get("ad"));
                if (!adKey) continue;
                const year = parseInteger(get("year"));
                const day = parseDay(get("day"), year);
                const investCents = parseCents(get("invest"), true);
                const revenueCents = parseCents(get("revenue"), true);
                if (!day || investCents === null || revenueCents === null || investCents < 0 || revenueCents < 0) {
                    skipped++;
                    continue;
                }
                const campaign = text(get("campaign"));
                const note = text(get("note"));
                rows.push({
                    day,
                    adKey,
                    campaign,
                    roasTarget: roasFromCampaign(campaign),
                    paused: /pausad[oa]/i.test(campaign ?? ""),
                    keyword: text(get("keyword")),
                    page: parsePositiveInteger(get("page")),
                    position: parsePositiveInteger(get("position")),
                    investCents,
                    revenueCents,
                    unitsAds: Math.max(0, parseInteger(get("unitsAds")) ?? 0),
                    unitsOrganic: parseInteger(get("unitsOrganic")),
                    marginCents: parseCents(get("margin"), false),
                    note,
                    isPartial: /dia parcial/i.test(note ?? ""),
                });
            }
            if (skipped > 0) warnings.push(`${skipped} linha(s) da Base Diária Chave foram ignoradas por data ou valor ilegível.`);
        }
    }

    // Registro de ajustes: cada mudança é um teste (hipótese, recuo, resultado, aprendizado).
    for (const sheet of workbook.worksheets) {
        const header = findHeader(sheet, ["code", "day", "change", "hypothesis"], ADJUSTMENT_RULES);
        if (!header) continue;
        const get = (row: ExcelJS.Row, name: string) => (header.cols.has(name) ? row.getCell(header.cols.get(name)!).value : null);
        for (let r = header.rowNumber + 1; r <= sheet.rowCount; r++) {
            const row = sheet.getRow(r);
            const code = text(get(row, "code"));
            if (!code || !/^[A-Za-z]\d+/.test(code)) continue;
            adjustments.push({
                code,
                day: parseDay(get(row, "day"), null),
                target: text(get(row, "target")),
                change: text(get(row, "change")),
                hypothesis: text(get(row, "hypothesis")),
                expected: text(get(row, "expected")),
                rollback: text(get(row, "rollback")),
                beforeText: text(get(row, "before")),
                reviewOn: parseDay(get(row, "reviewOn"), null),
                afterText: text(get(row, "after")),
                result: text(get(row, "result")),
                learning: text(get(row, "learning")),
                status: text(get(row, "status")),
            });
        }
        break;
    }
    if (adjustments.length === 0) warnings.push("Não achei o Registro de ajustes (aba com ID, Data, Ajuste e Por quê). O histórico diário segue normalmente.");
    return { rows, adjustments, warnings };
}
