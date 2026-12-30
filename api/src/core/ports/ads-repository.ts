import type { AdsAdjustment, AdsDayRow } from "../domain/ads.js";

export interface AdsImportRecord {
    id: string;
    filename: string | null;
    rowsDaily: number;
    rowsAdjustments: number;
    summary: Record<string, unknown> | null;
    createdAt: Date;
    undoneAt: Date | null;
}

export interface AdsRepository {
    listDaily(userId: string, from: string, to: string): Promise<AdsDayRow[]>;
    /** Dia mais antigo e mais recente com dados (null = nada importado). */
    dailyRange(userId: string): Promise<{ from: string; to: string } | null>;
    /**
     * Grava as linhas guardando a versão anterior de cada uma que mudar (o Mercado Livre revisa
     * gastos passados). `importId` liga tudo ao arquivo, para poder desfazer.
     */
    saveDaily(userId: string, importId: string, source: "import" | "manual", created: AdsDayRow[], changed: AdsDayRow[]): Promise<void>;
    listAdjustments(userId: string): Promise<AdsAdjustment[]>;
    saveAdjustments(userId: string, importId: string, rows: AdsAdjustment[]): Promise<void>;
    createImport(userId: string, input: { filename: string | null; rowsDaily: number; rowsAdjustments: number; summary: Record<string, unknown> }): Promise<string>;
    listImports(userId: string, limit: number): Promise<AdsImportRecord[]>;
    /** Desfaz: apaga o que a importação criou e restaura o que ela mudou. Devolve quantas linhas voltaram/saíram. */
    undoImport(userId: string, importId: string): Promise<{ removed: number; restored: number } | null>;
    getAdMap(userId: string): Promise<Map<string, string>>;
    setAdMapping(userId: string, adKey: string, mlb: string | null): Promise<void>;
}
