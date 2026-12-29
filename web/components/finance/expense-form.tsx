"use client";

import { useActionState, useState } from "react";
import { Loader2, Plus } from "lucide-react";
import { createExpenseAction, type ExpenseFormState } from "@/app/(app)/expenses/actions";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

const SUGGESTED = ["Aluguel", "Salários", "Pró-labore", "Embalagens", "Energia", "Internet e sistemas", "Contador", "Marketing", "Transporte", "Outros"];

export function ExpenseForm({ defaultMonth, categories }: { defaultMonth: string; categories: string[] }) {
    const [state, formAction, pending] = useActionState<ExpenseFormState, FormData>(createExpenseAction, { error: null });
    const [values, setValues] = useState({ month: defaultMonth, category: "", description: "", amount: "" });
    const bind = (field: keyof typeof values) => ({
        value: values[field],
        onChange: (event: React.ChangeEvent<HTMLInputElement>) => setValues((current) => ({ ...current, [field]: event.target.value })),
    });
    const options = [...new Set([...categories, ...SUGGESTED])];

    return (
        <form action={formAction} className="rounded-xl border border-line bg-surface p-5 shadow-card">
            <h2 className="text-[0.9375rem] font-semibold text-ink">Nova despesa</h2>
            <p className="text-sm text-ink-2">Custos fixos e operacionais do mês. Entram no DRE abaixo da margem de contribuição.</p>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-[10rem_minmax(0,1fr)_minmax(0,1fr)_10rem_auto] xl:items-end">
                <Field label="Mês" htmlFor="expense-month">
                    <Input id="expense-month" name="month" type="month" required {...bind("month")} />
                </Field>
                <Field label="Categoria" htmlFor="expense-category">
                    <Input id="expense-category" name="category" list="expense-categories" required maxLength={80} placeholder="Ex.: Aluguel" {...bind("category")} />
                    <datalist id="expense-categories">
                        {options.map((option) => (
                            <option key={option} value={option} />
                        ))}
                    </datalist>
                </Field>
                <Field label="Descrição" htmlFor="expense-description">
                    <Input id="expense-description" name="description" maxLength={200} placeholder="Opcional" {...bind("description")} />
                </Field>
                <Field label="Valor" htmlFor="expense-amount">
                    <div className="relative">
                        <span aria-hidden className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-ink-3">
                            R$
                        </span>
                        <Input id="expense-amount" name="amount" inputMode="decimal" required placeholder="0,00" className="pl-9 text-right tabular-nums" {...bind("amount")} />
                    </div>
                </Field>
                <Button type="submit" disabled={pending}>
                    {pending ? <Loader2 aria-hidden className="animate-spin" /> : <Plus aria-hidden />}
                    Adicionar
                </Button>
            </div>
            {state.error ? <p className="mt-3 text-sm font-medium text-danger">{state.error}</p> : null}
        </form>
    );
}
