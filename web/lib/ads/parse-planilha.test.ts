import ExcelJS from "exceljs";
import { describe, expect, it } from "vitest";
import { parseCents, parsePlanilha, roasFromCampaign } from "./parse-planilha";

describe("parseCents", () => {
    it.each([
        ["R$ 34.64", 3464],
        ["R$ 1,648.60", 164860],
        ["R$ 1.648,60", 164860],
        ["R$ 7,006.95", 700695],
        ["1648.6", 164860],
        ["R$ 770,89", 77089],
        ["R$ 5.000", 500000],
        [12.5, 1250],
        ["-R$ 271.04", -27104],
    ])("converte %s", (input, expected) => expect(parseCents(input, true)).toBe(expected));
    it("'R$ -' e vazio: zero só quando é investimento/faturamento; margem vazia continua vazia (nunca zero)", () => {
        expect(parseCents("R$ -", true)).toBe(0);
        expect(parseCents(null, true)).toBe(0);
        expect(parseCents("", false)).toBeNull();
        expect(parseCents(null, false)).toBeNull();
    });
    it("texto que não é número devolve null, nunca zero", () => expect(parseCents("abc", true)).toBeNull());
});

describe("roasFromCampaign", () => {
    it.each([
        ["Kit 16 Fenix 05/11 (ROAS 4x)", 4],
        ['Em Alta 26-10-23 (ROAS 6,25x)', 6.25],
        ["Campanha 50x50/mini band (ROAS 4,2x)", 4.2],
        ["Sem meta", null],
    ])("%s", (name, expected) => expect(roasFromCampaign(name)).toBe(expected));
});

async function workbook(): Promise<ArrayBuffer> {
    const wb = new ExcelJS.Workbook();
    const base = wb.addWorksheet("Base Diária Chave (data|anúncio)");
    base.addRow(["Resumo qualquer da aba"]);
    base.addRow(["Base Diária Chave (data|anúncio)", "Data", "Ano", "Mês", "Ano-Mês", "Anúncio", "Campanha", "Palavra-chave", "Pág.", "Pos.", "Investimento", "Faturamento Ads", "Unidades Ads", "Unidades sem Ads", "Margem contrib.", "ROAS", "ACOS", "Anotação", "Aba de origem"]);
    base.addRow(["46327|100x100 - 40mm", "1-Nov", 2026, 11, "2026-11", "100x100 - 40mm", "Campanha kit 16 (ROAS 5x)", "", "", "", "R$ 34.64", "R$ 398.00", 2, "", "", 11.49, "8.70%", "", "Novembro 2026 (diário)"]);
    base.addRow(["x", new Date(Date.UTC(2026, 11, 1)), 2026, 12, "2026-12", "50x50 - Kit 12", "Kit 12 50x50 Fenix 05/11 (ROAS 5x)", "tatame eva 50x50", 1, 7, "R$ 478.30", "R$ 4,573.49", 38, "", "", 9.56, "10.46%", "Dia completo (coleta 03/12 08h)", "Dezembro 2026 (diário)"]);
    base.addRow(["x", "1-Dec", 2026, 12, "2026-12", "30mm - Kit 16 Bicolor", "Em Alta Mix Fenix 05/11 (ROAS 10x) - pausado", "", "", "", "R$ -", "R$ -", 0, "", "", "", "", "Sem veiculação no dia", "Dezembro 2026 (diário)"]);
    base.addRow(["x", "29-Dec", 2026, 12, "2026-12", "50x50 - Kit 12", "Kit 12 (ROAS 5x)", "", "", "", "R$ 100.00", "R$ 500.00", 4, "", "", "", "", "Dia parcial (coleta 29/12)", "Dezembro 2026 (diário)"]);
    base.addRow(["x", "lixo", 2026, 12, "", "Kit X", "", "", "", "", "R$ 10.00", "R$ 0.00", 0, "", "", "", "", "", ""]);
    const plan = wb.addWorksheet("Plano e Aprendizado");
    plan.addRow(["1) REGISTRO DE AJUSTES (cada mudança é um teste)"]);
    plan.addRow(["ID", "Data", "Campanha / anúncio", "Ajuste (de → para)", "Por quê (hipótese)", "O que esperamos", "Regra de recuo (quando desfazer)", "Antes (referência)", "Revisar em", "Depois (preencher na revisão)", "Resultado", "Aprendizado", "Status"]);
    plan.addRow(["A00", "05/11/2026", "Conta toda", "Reestruturação Fenix", "Escalar o que vende", "Mais faturamento com ROAS saudável", "—", "Outubro: ROAS 6,2x", "05/12/2026", "Novembro: ROAS 4,0x", "➖ Misto", "Retorno decrescente", "Concluído"]);
    plan.addRow(["", "", "", "", "", "", "", "", "", "", "", "", ""]);
    const out = await wb.xlsx.writeBuffer();
    return out as ArrayBuffer;
}

describe("parsePlanilha", () => {
    it("lê a Base Diária Chave: datas, dinheiro em centavos, meta de ROAS, pausado e dia parcial", async () => {
        const parsed = await parsePlanilha(await workbook());
        expect(parsed.rows).toHaveLength(4);
        const [a, b, c, d] = parsed.rows as [typeof parsed.rows[0], typeof parsed.rows[0], typeof parsed.rows[0], typeof parsed.rows[0]];
        expect(a).toMatchObject({ day: "2026-11-01", adKey: "100x100 - 40mm", investCents: 3464, revenueCents: 39800, unitsAds: 2, roasTarget: 5, paused: false, isPartial: false });
        expect(b).toMatchObject({ day: "2026-12-01", investCents: 47830, revenueCents: 457349, unitsAds: 38, keyword: "tatame eva 50x50", page: 1, position: 7, marginCents: null });
        expect(c).toMatchObject({ investCents: 0, revenueCents: 0, paused: true, roasTarget: 10 });
        expect(d).toMatchObject({ day: "2026-12-29", isPartial: true });
    });
    it("linha com data ilegível é ignorada e avisada, não gravada", async () => {
        const parsed = await parsePlanilha(await workbook());
        expect(parsed.warnings.join(" ")).toContain("1 linha(s)");
        expect(parsed.rows.some((row) => row.adKey === "Kit X")).toBe(false);
    });
    it("lê o Registro de ajustes", async () => {
        const parsed = await parsePlanilha(await workbook());
        expect(parsed.adjustments).toHaveLength(1);
        expect(parsed.adjustments[0]).toMatchObject({ code: "A00", day: "2026-11-05", reviewOn: "2026-12-05", target: "Conta toda", status: "Concluído", result: "➖ Misto" });
    });
    it("arquivo sem a aba esperada avisa em vez de importar nada", async () => {
        const wb = new ExcelJS.Workbook();
        wb.addWorksheet("Outra coisa").addRow(["a", "b"]);
        const parsed = await parsePlanilha((await wb.xlsx.writeBuffer()) as ArrayBuffer);
        expect(parsed.rows).toEqual([]);
        expect(parsed.warnings.join(" ")).toContain("Base Diária Chave");
    });
});
