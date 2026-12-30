import { describe, expect, it } from "vitest";
import { addDays, daysBetween, parsePeriodParams, periodLabel, periodQuery, resolvePreset, todayInSaoPaulo } from "./periods";

const TODAY = "2026-12-30";

describe("resolvePreset", () => {
    it("hoje e ontem", () => {
        expect(resolvePreset("hoje", TODAY)).toEqual({ from: "2026-12-30", to: "2026-12-30" });
        expect(resolvePreset("ontem", TODAY)).toEqual({ from: "2026-12-29", to: "2026-12-29" });
    });
    it("7, 14, 30, 60 e 90 dias terminam ontem e têm exatamente esse número de dias", () => {
        for (const [preset, days] of [["7d", 7], ["14d", 14], ["30d", 30], ["60d", 60], ["90d", 90]] as const) {
            const { from, to } = resolvePreset(preset, TODAY);
            expect(to).toBe("2026-12-29");
            expect(daysBetween(from, to)).toBe(days);
        }
        expect(resolvePreset("7d", TODAY)).toEqual({ from: "2026-12-23", to: "2026-12-29" });
    });
    it("este mês vai do dia 1 até hoje; mês passado é o mês inteiro, inclusive na virada do ano", () => {
        expect(resolvePreset("mes", TODAY)).toEqual({ from: "2026-12-01", to: "2026-12-30" });
        expect(resolvePreset("mes_passado", TODAY)).toEqual({ from: "2026-11-01", to: "2026-11-30" });
        expect(resolvePreset("mes_passado", "2027-01-03")).toEqual({ from: "2026-12-01", to: "2026-12-31" });
        expect(resolvePreset("mes_passado", "2028-03-15")).toEqual({ from: "2028-02-01", to: "2028-02-29" });
    });
    it("hoje no dia 1º: este mês é um dia só", () => {
        expect(resolvePreset("mes", "2027-01-01")).toEqual({ from: "2027-01-01", to: "2027-01-01" });
    });
});

describe("parsePeriodParams", () => {
    it("sem parâmetros: 7 dias, comparando com o período anterior", () => {
        expect(parsePeriodParams({}, TODAY)).toEqual({ preset: "7d", from: "2026-12-23", to: "2026-12-29", compare: "previous" });
    });
    it("preset conhecido e comparação escolhida", () => {
        expect(parsePeriodParams({ periodo: "30d", compare: "month" }, TODAY)).toMatchObject({ preset: "30d", compare: "month" });
        expect(parsePeriodParams({ periodo: "hoje", compare: "none" }, TODAY)).toMatchObject({ preset: "hoje", from: TODAY, to: TODAY, compare: "none" });
    });
    it("período personalizado válido", () => {
        expect(parsePeriodParams({ periodo: "custom", de: "2026-11-10", ate: "2026-11-20" }, TODAY)).toEqual({ preset: "custom", from: "2026-11-10", to: "2026-11-20", compare: "previous" });
    });
    it("valores inválidos (data inexistente, invertida, longa demais, preset desconhecido) caem no padrão sem quebrar", () => {
        const padrao = { preset: "7d", from: "2026-12-23", to: "2026-12-29", compare: "previous" };
        expect(parsePeriodParams({ periodo: "custom", de: "2026-02-31", ate: "2026-03-05" }, TODAY)).toEqual(padrao);
        expect(parsePeriodParams({ periodo: "custom", de: "2026-12-10", ate: "2026-12-01" }, TODAY)).toEqual(padrao);
        expect(parsePeriodParams({ periodo: "custom", de: "2025-01-01", ate: "2026-12-30" }, TODAY)).toEqual(padrao);
        expect(parsePeriodParams({ periodo: "custom" }, TODAY)).toEqual(padrao);
        expect(parsePeriodParams({ periodo: "xpto", compare: "xpto" }, TODAY)).toEqual(padrao);
    });
    it("aceita exatamente 366 dias", () => {
        expect(parsePeriodParams({ periodo: "custom", de: "2025-12-30", ate: "2026-12-30" }, TODAY).preset).toBe("custom");
    });
});

describe("periodQuery e rótulos", () => {
    it("monta a URL só com o necessário", () => {
        expect(periodQuery({ preset: "7d", from: "x", to: "y", compare: "previous" }, { tab: "visao" })).toBe("tab=visao&periodo=7d");
        expect(periodQuery({ preset: "custom", from: "2026-11-10", to: "2026-11-20", compare: "month" })).toBe("periodo=custom&de=2026-11-10&ate=2026-11-20&compare=month");
    });
    it("rótulo de um dia e de intervalo", () => {
        expect(periodLabel("2026-12-30", "2026-12-30")).toBe("30/12/2026");
        expect(periodLabel("2026-12-01", "2026-12-07")).toBe("01/12/2026 a 07/12/2026");
    });
    it("hoje no fuso de São Paulo (23h de 31/12 em Brasília já é 01/01 em UTC)", () => {
        expect(todayInSaoPaulo(new Date("2027-01-01T02:30:00Z"))).toBe("2026-12-31");
        expect(todayInSaoPaulo(new Date("2027-01-01T03:30:00Z"))).toBe("2027-01-01");
        expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    });
});
