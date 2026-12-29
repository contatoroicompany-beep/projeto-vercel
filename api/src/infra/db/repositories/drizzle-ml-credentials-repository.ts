import { and, eq, notExists, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { DatabaseError } from "pg";
import { CredentialInUseError } from "../../../core/domain/errors.js";
import type {
    CreateCredentialInput,
    MLCredential,
    MLCredentialsRepository,
    MLCredentialWithSecret,
    UpdateCredentialInput,
} from "../../../core/ports/ml-credentials-repository.js";
import { decrypt, encrypt } from "../../crypto/token-cipher.js";
import { mlAccounts, mlApiCredentials } from "../drizzle/schema.js";

const FOREIGN_KEY_VIOLATION = "23503";

const PUBLIC_COLUMNS = {
    id: mlApiCredentials.id,
    userId: mlApiCredentials.userId,
    label: mlApiCredentials.label,
    clientId: mlApiCredentials.clientId,
};

export class DrizzleMLCredentialsRepository implements MLCredentialsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listCredentials(userId: string): Promise<MLCredential[]> {
        return this.db
            .select(PUBLIC_COLUMNS)
            .from(mlApiCredentials)
            .where(eq(mlApiCredentials.userId, userId));
    }

    async createCredential(userId: string, input: CreateCredentialInput): Promise<MLCredential> {
        const [row] = await this.db
            .insert(mlApiCredentials)
            .values({
                userId,
                label: input.label,
                clientId: input.clientId,
                clientSecret: encrypt(input.clientSecret),
            })
            .returning(PUBLIC_COLUMNS);
        return row;
    }

    async getCredential(userId: string, credentialId: string): Promise<MLCredentialWithSecret | null> {
        const [row] = await this.db
            .select()
            .from(mlApiCredentials)
            .where(and(eq(mlApiCredentials.id, credentialId), eq(mlApiCredentials.userId, userId)));

        if (!row) {
            return null;
        }

        return {
            id: row.id,
            userId: row.userId,
            label: row.label,
            clientId: row.clientId,
            clientSecret: decrypt(row.clientSecret),
        };
    }

    async updateCredential(
        userId: string,
        credentialId: string,
        input: UpdateCredentialInput,
    ): Promise<MLCredential | null> {
        const changes: Partial<typeof mlApiCredentials.$inferInsert> = {};
        if (input.label !== undefined) {
            changes.label = input.label;
        }
        if (input.clientId !== undefined) {
            changes.clientId = input.clientId;
        }
        if (input.clientSecret !== undefined) {
            changes.clientSecret = encrypt(input.clientSecret);
        }
        if (Object.keys(changes).length === 0) {
            throw new Error("updateCredential requires at least one field");
        }
        changes.updatedAt = new Date();

        // Single statement: the "not in use" check and the write are atomic, so a connection
        // linked concurrently cannot slip between a check and an update.
        const [updated] = await this.db
            .update(mlApiCredentials)
            .set(changes)
            .where(
                and(
                    eq(mlApiCredentials.id, credentialId),
                    eq(mlApiCredentials.userId, userId),
                    notExists(
                        this.db
                            .select({ one: sql`1` })
                            .from(mlAccounts)
                            .where(eq(mlAccounts.credentialId, mlApiCredentials.id)),
                    ),
                ),
            )
            .returning(PUBLIC_COLUMNS);
        if (updated) {
            return updated;
        }

        const [existing] = await this.db
            .select({ id: mlApiCredentials.id })
            .from(mlApiCredentials)
            .where(and(eq(mlApiCredentials.id, credentialId), eq(mlApiCredentials.userId, userId)));
        if (existing) {
            throw new CredentialInUseError(`credential ${credentialId} is in use by an active ML connection`);
        }
        return null;
    }

    async deleteCredential(userId: string, credentialId: string): Promise<void> {
        try {
            await this.db
                .delete(mlApiCredentials)
                .where(and(eq(mlApiCredentials.id, credentialId), eq(mlApiCredentials.userId, userId)));
        } catch (err) {
            // drizzle-orm's node-postgres driver wraps the raw pg error in a
            // DrizzleQueryError — the underlying pg.DatabaseError (with the
            // Postgres error `code`) lives at `.cause`, not on the wrapper
            // itself. Verified empirically against this drizzle-orm version;
            // `err instanceof DatabaseError` is always false here.
            const cause = (err as { cause?: unknown }).cause;
            if (cause instanceof DatabaseError && cause.code === FOREIGN_KEY_VIOLATION) {
                throw new CredentialInUseError(
                    `credential ${credentialId} is in use by an active ML connection`,
                );
            }
            throw err;
        }
    }
}
