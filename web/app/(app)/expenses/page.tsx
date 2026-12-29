import type { Metadata } from "next";
import { getExpenses } from "@/lib/api-client";
import { isoDate } from "@/lib/period";
import { withSession } from "@/lib/server/api";
import { ExpenseForm } from "@/components/finance/expense-form";
import { ExpenseList } from "@/components/finance/expense-list";
import { StatementImport } from "@/components/finance/statement-import";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Despesas e extrato" };

export default async function ExpensesPage() {
    const expenses = await withSession((config) => getExpenses(config));
    const categories = [...new Set(expenses.map((expense) => expense.category))];

    return (
        <>
            <PageHeader title="Despesas e extrato" description="As despesas operacionais e o extrato do Mercado Pago que completam o DRE." />
            <div className="space-y-6">
                <ExpenseForm defaultMonth={isoDate(new Date()).slice(0, 7)} categories={categories} />
                <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
                    <ExpenseList expenses={expenses} />
                    <StatementImport />
                </div>
            </div>
        </>
    );
}
