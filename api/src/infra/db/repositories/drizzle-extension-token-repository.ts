import { and, desc, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { ExtensionTokenInfo, ExtensionTokenRepository } from "../../../core/ports/extension-token-repository.js";
import { extensionTokens } from "../drizzle/schema.js";

export class DrizzleExtensionTokenRepository implements ExtensionTokenRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async create(userId: string, tokenHash: string, label: string | null): Promise<string> {
        const [row] = await this.db.insert(extensionTokens).values({ userId, tokenHash, label }).returning({ id: extensionTokens.id });
        return row!.id;
    }

    async resolve(tokenHash: string): Promise<string | null> {
        const [row] = await this.db
            .update(extensionTokens)
            .set({ lastUsedAt: new Date() })
            .where(eq(extensionTokens.tokenHash, tokenHash))
            .returning({ userId: extensionTokens.userId });
        return row?.userId ?? null;
    }

    async list(userId: string): Promise<ExtensionTokenInfo[]> {
        return this.db
            .select({ id: extensionTokens.id, label: extensionTokens.label, createdAt: extensionTokens.createdAt, lastUsedAt: extensionTokens.lastUsedAt })
            .from(extensionTokens)
            .where(eq(extensionTokens.userId, userId))
            .orderBy(desc(extensionTokens.createdAt));
    }

    async revoke(userId: string, id: string): Promise<boolean> {
        const deleted = await this.db
            .delete(extensionTokens)
            .where(and(eq(extensionTokens.userId, userId), eq(extensionTokens.id, id)))
            .returning({ id: extensionTokens.id });
        return deleted.length > 0;
    }
}
