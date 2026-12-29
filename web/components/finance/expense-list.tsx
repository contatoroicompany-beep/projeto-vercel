"use client";

import { useState } from "react";
import { Receipt, Trash2 } from "lucide-react";
import type { Expense } from "@/lib/api-client";
import { formatBrl } from "@/lib/format";
import { deleteExpenseAction } from "@/app/(app)/expenses/actions";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";

const MONTH = new Intl.DateTimeFormat("pt-BR", { month: "long", year: "numeric", timeZone: "UTC" });

export function ExpenseList({ expenses }: { expenses: Expense[] }) {
    const [deleting, setDeleting] = useState<Expense | null>(null);
    const months = [...new Set(expenses.map((expense) => expense.month))].sort().reverse();

    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <h2 className="border-b border-line px-5 py-4 text-[0.9375rem] font-semibold text-ink">Despesas lançadas</h2>
            {expenses.length === 0 ? (
                <EmptyState icon={Receipt} title="Nenhuma despesa lançada" description="Lance aluguel, salários, embalagens e outros custos para o DRE mostrar o resultado real." />
            ) : (
                <div className="divide-y divide-line">
                    {months.map((month) => {
                        const items = expenses.filter((expense) => expense.month === month);
                        const total = items.reduce((sum, expense) => sum + expense.amount, 0);
                        return (
                            <div key={month} className="px-5 py-4">
                                <div className="mb-2 flex items-center justify-between">
                                    <h3 className="text-sm font-semibold text-ink capitalize">{MONTH.format(new Date(`${month}T00:00:00Z`))}</h3>
                                    <span className="tabular text-sm font-semibold text-ink">{formatBrl(total)}</span>
                                </div>
                                <ul className="divide-y divide-line/70">
                                    {items.map((expense) => (
                                        <li key={expense.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                                            <span className="min-w-0">
                                                <span className="font-medium text-ink">{expense.category}</span>
                                                {expense.description ? <span className="text-ink-2"> · {expense.description}</span> : null}
                                            </span>
                                            <span className="flex items-center gap-2">
                                                <span className="tabular text-ink">{formatBrl(expense.amount)}</span>
                                                <Button variant="ghost" size="icon-sm" aria-label={`Remover ${expense.category}`} onClick={() => setDeleting(expense)}>
                                                    <Trash2 aria-hidden className="text-ink-3" />
                                                </Button>
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}
            <ConfirmDialog
                open={deleting !== null}
                onOpenChange={(open) => !open && setDeleting(null)}
                title="Remover despesa?"
                tone="danger"
                description={deleting ? `${deleting.category} · ${formatBrl(deleting.amount)}` : ""}
                confirmLabel="Remover"
                onConfirm={() => (deleting ? deleteExpenseAction(deleting.id) : undefined)}
            />
        </section>
    );
}
