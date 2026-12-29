"use server";

import { revalidatePath } from "next/cache";
import { redirect, unstable_rethrow } from "next/navigation";
import { createExpense, deleteExpense, importMpStatement } from "@/lib/api-client";
import { parseLocaleNumber } from "@/lib/format";
import { withSession } from "@/lib/server/api";

export interface ExpenseFormState {
    error: string | null;
}

export async function createExpenseAction(_previous: ExpenseFormState, formData: FormData): Promise<ExpenseFormState> {
    const month = String(formData.get("month") ?? "");
    const category = String(formData.get("category") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const amount = parseLocaleNumber(String(formData.get("amount") ?? ""));
    if (!/^\d{4}-\d{2}$/.test(month)) return { error: "Escolha o mês." };
    if (category === "") return { error: "Informe a categoria." };
    if (amount === null || amount <= 0) return { error: "Informe um valor maior que zero." };
    try {
        await withSession((config) =>
            createExpense({ month: `${month}-01`, category, description: description || null, amount: Math.round(amount * 100) }, config),
        );
    } catch (error) {
        unstable_rethrow(error);
        return { error: "Não foi possível salvar a despesa." };
    }
    revalidatePath("/expenses");
    revalidatePath("/dre");
    redirect("/expenses?toast=expense_saved");
}

export async function deleteExpenseAction(id: string): Promise<void> {
    await withSession((config) => deleteExpense(id, config));
    revalidatePath("/expenses");
    revalidatePath("/dre");
    redirect("/expenses?toast=expense_deleted");
}

export async function importStatementAction(
    lines: { releaseDate: string; description: string; referenceId: string | null; amount: number }[],
): Promise<{ ok: true; imported: number; skipped: number } | { ok: false; error: string }> {
    if (lines.length === 0) return { ok: false, error: "Nenhuma movimentação encontrada no arquivo." };
    try {
        const result = await withSession((config) => importMpStatement(lines, config));
        revalidatePath("/dre");
        return { ok: true, imported: result.imported, skipped: result.skipped };
    } catch (error) {
        unstable_rethrow(error);
        return { ok: false, error: "Não foi possível importar o extrato (máximo de 20.000 linhas por arquivo)." };
    }
}
