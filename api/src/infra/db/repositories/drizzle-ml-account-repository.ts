import { and, asc, eq, inArray, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type {
    MlAccount,
    MlAccountTokens,
    MLAccountRepository,
} from "../../../core/ports/ml-account-repository.js";
import { decrypt, encrypt } from "../../crypto/token-cipher.js";
import { mlAccounts } from "../drizzle/schema.js";

type AccountRow = typeof mlAccounts.$inferSelect;

function toAccount(row: AccountRow): MlAccount {
    return {
        userId: row.userId,
        mlUserId: row.mlUserId,
        nickname: row.nickname,
        credentialId: row.credentialId,
        accessToken: decrypt(row.accessToken),
        refreshToken: decrypt(row.refreshToken),
        expiresAt: row.expiresAt,
        salesSyncedThrough: row.salesSyncedThrough,
    };
}

export class DrizzleMLAccountRepository implements MLAccountRepository {
    constructor(private readonly db: NodePgDatabase) {}

    /** The given account, or the user's primary one: the first connected. */
    async getAccount(userId: string, mlUserId?: string): Promise<MlAccount | null> {
        const [row] = await this.db
            .select()
            .from(mlAccounts)
            .where(mlUserId === undefined ? eq(mlAccounts.userId, userId) : and(eq(mlAccounts.userId, userId), eq(mlAccounts.mlUserId, mlUserId)))
            .orderBy(asc(mlAccounts.createdAt))
            .limit(1);
        return row ? toAccount(row) : null;
    }

    async listAccounts(userId: string): Promise<MlAccount[]> {
        const rows = await this.db.select().from(mlAccounts).where(eq(mlAccounts.userId, userId)).orderBy(asc(mlAccounts.createdAt));
        return rows.map(toAccount);
    }

    async updateTokens(userId: string, tokens: MlAccountTokens, mlUserId?: string): Promise<void> {
        const target = mlUserId ?? (await this.getAccount(userId))?.mlUserId;
        if (target === undefined) return;
        await this.db
            .update(mlAccounts)
            .set({
                accessToken: encrypt(tokens.accessToken),
                refreshToken: encrypt(tokens.refreshToken),
                expiresAt: tokens.expiresAt,
                updatedAt: new Date(),
            })
            .where(and(eq(mlAccounts.userId, userId), eq(mlAccounts.mlUserId, target)));
    }

    async linkAccount(
        userId: string,
        mlUserId: string,
        credentialId: string,
        tokens: MlAccountTokens,
        nickname: string | null = null,
    ): Promise<void> {
        const accessToken = encrypt(tokens.accessToken);
        const refreshToken = encrypt(tokens.refreshToken);

        await this.db
            .insert(mlAccounts)
            .values({
                userId,
                mlUserId,
                nickname,
                credentialId,
                accessToken,
                refreshToken,
                expiresAt: tokens.expiresAt,
            })
            .onConflictDoUpdate({
                target: [mlAccounts.userId, mlAccounts.mlUserId],
                set: {
                    credentialId,
                    accessToken,
                    refreshToken,
                    expiresAt: tokens.expiresAt,
                    ...(nickname ? { nickname } : {}),
                    updatedAt: new Date(),
                },
            });
    }

    async unlinkAccount(userId: string, mlUserId?: string): Promise<void> {
        await this.db
            .delete(mlAccounts)
            .where(mlUserId === undefined ? eq(mlAccounts.userId, userId) : and(eq(mlAccounts.userId, userId), eq(mlAccounts.mlUserId, mlUserId)));
    }

    async setSalesSyncedThrough(userId: string, mlUserId: string, syncedThrough: Date | null): Promise<void> {
        await this.db
            .update(mlAccounts)
            .set({ salesSyncedThrough: syncedThrough })
            .where(and(eq(mlAccounts.userId, userId), eq(mlAccounts.mlUserId, mlUserId)));
    }

    async listLinkedUserIds(userIds: string[]): Promise<Set<string>> {
        if (userIds.length === 0) {
            return new Set();
        }

        const rows = await this.db
            .select({ userId: mlAccounts.userId })
            .from(mlAccounts)
            .where(inArray(mlAccounts.userId, userIds));

        return new Set(rows.map((row) => row.userId));
    }

    async withRefreshLock<T>(userId: string, mlUserId: string, fn: () => Promise<T>): Promise<T> {
        // Trava de transação no Postgres: solta sozinha no fim (ou se o processo cair).
        return this.db.transaction(async (tx) => {
            await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`ml-refresh:${userId}:${mlUserId}`}))`);
            return fn();
        });
    }
}
