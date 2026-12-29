import { createHash } from "node:crypto";
import { and, asc, eq, gte, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { centsToReaisString, reaisStringToCents, toCents } from "../../../core/domain/money.js";
import type {
    Expense,
    FinanceRepository,
    MonthlyStatementTotals,
    StatementLineInput,
} from "../../../core/ports/finance-repository.js";
import { expenses, mpStatementLines } from "../drizzle/schema.js";

/** "YYYY-MM-01" of the month after the given one (exclusive upper bound). */
function nextMonth(month: string): string {
    const [year, mon] = month.split("-").map(Number) as [number, number];
    const date = new Date(Date.UTC(year, mon, 1));
    return date.toISOString().slice(0, 10);
}

export class DrizzleFinanceRepository implements FinanceRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listExpenses(userId: string, fromMonth: string, toMonth: string): Promise<Expense[]> {
        const rows = await this.db
            .select()
            .from(expenses)
            .where(and(eq(expenses.userId, userId), gte(expenses.month, fromMonth), lt(expenses.month, nextMonth(toMonth))))
            .orderBy(asc(expenses.month), asc(expenses.category));
        return rows.map((row) => ({
            id: row.id,
            month: row.month,
            category: row.category,
            description: row.description,
            amount: reaisStringToCents(row.amount),
        }));
    }

    async createExpense(userId: string, input: Omit<Expense, "id">): Promise<Expense> {
        const [row] = await this.db
            .insert(expenses)
            .values({
                userId,
                month: input.month,
                category: input.category,
                description: input.description,
                amount: centsToReaisString(input.amount),
            })
            .returning();
        return { ...input, id: row!.id };
    }

    async deleteExpense(userId: string, id: string): Promise<boolean> {
        const deleted = await this.db
            .delete(expenses)
            .where(and(eq(expenses.userId, userId), eq(expenses.id, id)))
            .returning({ id: expenses.id });
        return deleted.length > 0;
    }

    async importStatementLines(userId: string, lines: StatementLineInput[]): Promise<number> {
        if (lines.length === 0) return 0;
        // Same date + description + reference + amount = same line; the occurrence index keeps
        // two genuinely identical lines in one file apart.
        const seen = new Map<string, number>();
        const values = lines.map((line) => {
            const base = [line.releaseDate, line.description, line.referenceId ?? "", line.amount].join("|");
            const occurrence = (seen.get(base) ?? 0) + 1;
            seen.set(base, occurrence);
            return {
                userId,
                lineHash: createHash("sha256").update(`${base}|${occurrence}`).digest("hex"),
                releaseDate: line.releaseDate,
                description: line.description,
                referenceId: line.referenceId,
                amount: centsToReaisString(line.amount),
            };
        });
        let inserted = 0;
        for (let start = 0; start < values.length; start += 500) {
            const rows = await this.db
                .insert(mpStatementLines)
                .values(values.slice(start, start + 500))
                .onConflictDoNothing({ target: [mpStatementLines.userId, mpStatementLines.lineHash] })
                .returning({ id: mpStatementLines.id });
            inserted += rows.length;
        }
        return inserted;
    }

    async statementTotals(userId: string, fromMonth: string, toMonth: string): Promise<MonthlyStatementTotals[]> {
        const result = await this.db.execute<{ month: string; credits: string; debits: string; lines: string }>(sql`
            select to_char(date_trunc('month', release_date), 'YYYY-MM-01') as month,
                   coalesce(sum(amount) filter (where amount > 0), 0)::text as credits,
                   coalesce(sum(amount) filter (where amount < 0), 0)::text as debits,
                   count(*)::text as lines
            from mp_statement_lines
            where user_id = ${userId} and release_date >= ${fromMonth} and release_date < ${nextMonth(toMonth)}
            group by 1 order by 1
        `);
        return result.rows.map((row) => ({
            month: row.month,
            credits: toCents(Math.round(Number(row.credits) * 100)),
            debits: toCents(Math.round(Number(row.debits) * 100)),
            lines: Number(row.lines),
        }));
    }
}
