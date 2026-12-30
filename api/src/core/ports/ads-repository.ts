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
     * Grava a importação INTEIRA numa única transação (registro, linhas e ajustes): ou entra tudo, ou nada.
     * Guarda a versão anterior de cada linha que mudar (o Mercado Livre revisa gastos passados).
     */
    saveImport(userId: string, input: {
        filename: string | null;
        summary: Record<string, unknown>;
        created: AdsDayRow[];
        changed: AdsDayRow[];
        adjustments: AdsAdjustment[];
    }): Promise<string>;
    listAdjustments(userId: string): Promise<AdsAdjustment[]>;
    listImports(userId: string, limit: number): Promise<AdsImportRecord[]>;
    /**
     * Desfaz: apaga o que a importação criou e restaura o que ela mudou. Só desfaz a importação mais recente
     * ainda ativa ("later_import_exists" caso contrário): desfazer fora de ordem apagaria a mudança de outra.
     * null = não existe ou já foi desfeita.
     */
    undoImport(userId: string, importId: string): Promise<{ removed: number; restored: number } | null | "later_import_exists">;
    getAdMap(userId: string): Promise<Map<string, string>>;
    setAdMapping(userId: string, adKey: string, mlb: string | null): Promise<void>;
}
