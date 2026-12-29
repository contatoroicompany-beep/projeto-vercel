import type { Cents } from "../domain/money.js";

export interface Expense {
    id: string;
    /** "YYYY-MM-01". */
    month: string;
    category: string;
    description: string | null;
    amount: Cents;
}

export interface StatementLineInput {
    /** "YYYY-MM-DD". */
    releaseDate: string;
    description: string;
    referenceId: string | null;
    /** Signed: credits positive, debits negative. */
    amount: Cents;
}

export interface MonthlyStatementTotals {
    /** "YYYY-MM-01". */
    month: string;
    credits: Cents;
    debits: Cents;
    lines: number;
}

export interface FinanceRepository {
    listExpenses(userId: string, fromMonth: string, toMonth: string): Promise<Expense[]>;
    createExpense(userId: string, input: Omit<Expense, "id">): Promise<Expense>;
    deleteExpense(userId: string, id: string): Promise<boolean>;
    /** Idempotent: a line already imported (same content) is skipped. Returns how many were new. */
    importStatementLines(userId: string, lines: StatementLineInput[]): Promise<number>;
    statementTotals(userId: string, fromMonth: string, toMonth: string): Promise<MonthlyStatementTotals[]>;
}
