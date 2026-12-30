"use server";

import { revalidatePath } from "next/cache";
import { unstable_rethrow } from "next/navigation";
import {
    ADS_ROW_LIMIT, ApiClientError, commitAdsImport, previewAdsImport, setAdsMapping, undoAdsImport,
    type AdsImportPreview,
} from "@/lib/api-client";
import { withSession } from "@/lib/server/api";
import { parsePlanilha } from "@/lib/ads/parse-planilha";

const MAX_BYTES = 3_500_000;

export type PreviewOutcome =
    | { status: "ok"; preview: AdsImportPreview; warnings: string[]; filename: string }
    | { status: "error"; message: string };

export type CommitOutcome =
    | { status: "ok"; importId: string; created: number; changed: number }
    | { status: "error"; message: string };

async function parseUpload(formData: FormData) {
    const file = formData.get("file");
    if (!(file instanceof File) || file.size === 0) throw new Error("Escolha o arquivo .xlsx da planilha.");
    if (!file.name.toLowerCase().endsWith(".xlsx")) throw new Error("O arquivo precisa ser .xlsx (Arquivo → Fazer download → Microsoft Excel).");
    if (file.size > MAX_BYTES) throw new Error("Arquivo grande demais (máximo 3,5 MB).");
    const parsed = await parsePlanilha(Buffer.from(await file.arrayBuffer()));
    return { parsed, filename: file.name };
}

const describe = (error: unknown) =>
    error instanceof ApiClientError
        ? error.status === 413
            ? `Arquivo com linhas demais para enviar de uma vez (máximo ${ADS_ROW_LIMIT.toLocaleString("pt-BR")} linhas de histórico).`
            : error.status === 400
              ? "O servidor não aceitou algum valor do arquivo. Nada foi gravado: confira datas e números da planilha."
              : `O servidor recusou (${error.status}). Nada foi gravado.`
        : error instanceof Error
          ? error.message
          : "Erro inesperado. Nada foi gravado.";

/** Lê a planilha e mostra o que seria criado, mudado e repetido. Não grava nada. */
export async function previewImportAction(_previous: PreviewOutcome | null, formData: FormData): Promise<PreviewOutcome> {
    try {
        const { parsed, filename } = await parseUpload(formData);
        if (parsed.rows.length === 0) return { status: "error", message: parsed.warnings[0] ?? "Nenhuma linha de Publicidade encontrada no arquivo." };
        const preview = await withSession((config) => previewAdsImport(config, { filename, rows: parsed.rows, adjustments: parsed.adjustments }));
        return { status: "ok", preview, warnings: parsed.warnings, filename };
    } catch (error) {
        unstable_rethrow(error);
        return { status: "error", message: describe(error) };
    }
}

/** Grava de verdade (com a versão anterior de cada linha mudada guardada) e liga tudo a uma importação, que pode ser desfeita. */
export async function commitImportAction(_previous: CommitOutcome | null, formData: FormData): Promise<CommitOutcome> {
    try {
        const { parsed, filename } = await parseUpload(formData);
        const result = await withSession((config) => commitAdsImport(config, { filename, rows: parsed.rows, adjustments: parsed.adjustments }));
        revalidatePath("/ads");
        return { status: "ok", importId: result.importId, created: result.preview.created, changed: result.preview.changed };
    } catch (error) {
        unstable_rethrow(error);
        return { status: "error", message: describe(error) };
    }
}

export async function undoImportAction(importId: string): Promise<"ok" | "later_import_exists" | "error"> {
    try {
        await withSession((config) => undoAdsImport(config, importId));
        revalidatePath("/ads");
        return "ok";
    } catch (error) {
        unstable_rethrow(error);
        // Só a importação mais recente pode ser desfeita: desfazer uma antiga apagaria a mudança de outra.
        if (error instanceof ApiClientError && error.status === 409) return "later_import_exists";
        return "error";
    }
}

export async function mapAdAction(adKey: string, mlb: string | null): Promise<"ok" | "error"> {
    try {
        await withSession((config) => setAdsMapping(config, adKey, mlb));
        revalidatePath("/ads");
        return "ok";
    } catch (error) {
        unstable_rethrow(error);
        return "error";
    }
}
