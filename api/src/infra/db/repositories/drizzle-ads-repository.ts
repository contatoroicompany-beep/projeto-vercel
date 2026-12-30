import { and, desc, eq, gt, gte, isNull, lte, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import type { AdsAdjustment, AdsDayRow } from "../../../core/domain/ads.js";
import type { AdsImportRecord, AdsRepository } from "../../../core/ports/ads-repository.js";
import { adsAdMap, adsAdjustments, adsDaily, adsDailyRevisions, adsImports } from "../drizzle/schema.js";

type DailyRow = typeof adsDaily.$inferSelect;

function toDomain(row: DailyRow): AdsDayRow {
    return {
        day: row.day,
        adKey: row.adKey,
        campaign: row.campaign,
        roasTarget: row.roasTarget === null ? null : Number(row.roasTarget),
        paused: row.paused,
        keyword: row.keyword,
        page: row.page,
        position: row.position,
        investCents: row.investCents,
        revenueCents: row.revenueCents,
        unitsAds: row.unitsAds,
        unitsOrganic: row.unitsOrganic,
        marginCents: row.marginCents,
        note: row.note,
        isPartial: row.isPartial,
    };
}

function toValues(userId: string, importId: string, source: string, row: AdsDayRow) {
    return {
        userId,
        day: row.day,
        adKey: row.adKey,
        campaign: row.campaign,
        roasTarget: row.roasTarget === null ? null : row.roasTarget.toFixed(2),
        paused: row.paused,
        keyword: row.keyword,
        page: row.page,
        position: row.position,
        investCents: row.investCents,
        revenueCents: row.revenueCents,
        unitsAds: row.unitsAds,
        unitsOrganic: row.unitsOrganic,
        marginCents: row.marginCents,
        note: row.note,
        source,
        isPartial: row.isPartial,
        collectedAt: new Date(),
        importId,
    };
}

export class DrizzleAdsRepository implements AdsRepository {
    constructor(private readonly db: NodePgDatabase) {}

    async listDaily(userId: string, from: string, to: string): Promise<AdsDayRow[]> {
        const rows = await this.db
            .select()
            .from(adsDaily)
            .where(and(eq(adsDaily.userId, userId), gte(adsDaily.day, from), lte(adsDaily.day, to)))
            .orderBy(adsDaily.day, adsDaily.adKey);
        return rows.map(toDomain);
    }

    async dailyRange(userId: string): Promise<{ from: string; to: string } | null> {
        const [row] = await this.db
            .select({ from: sql<string | null>`min(${adsDaily.day})::text`, to: sql<string | null>`max(${adsDaily.day})::text` })
            .from(adsDaily)
            .where(eq(adsDaily.userId, userId));
        return row?.from && row.to ? { from: row.from, to: row.to } : null;
    }

    async listAdjustments(userId: string): Promise<AdsAdjustment[]> {
        const rows = await this.db.select().from(adsAdjustments).where(eq(adsAdjustments.userId, userId)).orderBy(adsAdjustments.code);
        return rows.map((row) => ({
            code: row.code, day: row.day, target: row.target, change: row.change, hypothesis: row.hypothesis,
            expected: row.expected, rollback: row.rollback, beforeText: row.beforeText, reviewOn: row.reviewOn,
            afterText: row.afterText, result: row.result, learning: row.learning, status: row.status,
        }));
    }

    async saveImport(
        userId: string,
        input: { filename: string | null; summary: Record<string, unknown>; created: AdsDayRow[]; changed: AdsDayRow[]; adjustments: AdsAdjustment[] },
    ): Promise<string> {
        return this.db.transaction(async (tx) => {
            const existingCodes = new Set(
                (await tx.select({ code: adsAdjustments.code }).from(adsAdjustments).where(eq(adsAdjustments.userId, userId))).map((row) => row.code),
            );
            const newAdjustments = input.adjustments.filter((row) => !existingCodes.has(row.code));
            const [record] = await tx
                .insert(adsImports)
                .values({
                    userId,
                    filename: input.filename,
                    rowsDaily: input.created.length + input.changed.length,
                    rowsAdjustments: newAdjustments.length,
                    summary: input.summary,
                })
                .returning({ id: adsImports.id });
            const importId = record!.id;

            // Guarda a versão anterior de cada linha que muda, antes de sobrescrever.
            for (const row of input.changed) {
                await tx.execute(sql`
                    INSERT INTO ads_daily_revisions
                        (user_id, day, ad_key, campaign, roas_target, paused, keyword, page, position, invest_cents, revenue_cents,
                         units_ads, units_organic, margin_cents, note, source, is_partial, collected_at, import_id, revised_by_import_id)
                    SELECT user_id, day, ad_key, campaign, roas_target, paused, keyword, page, position, invest_cents, revenue_cents,
                           units_ads, units_organic, margin_cents, note, source, is_partial, collected_at, import_id, ${importId}::uuid
                    FROM ads_daily WHERE user_id = ${userId} AND day = ${row.day} AND ad_key = ${row.adKey}`);
            }
            for (const row of [...input.created, ...input.changed]) {
                const values = toValues(userId, importId, "import", row);
                await tx
                    .insert(adsDaily)
                    .values(values)
                    .onConflictDoUpdate({
                        target: [adsDaily.userId, adsDaily.day, adsDaily.adKey],
                        set: { ...values, userId: undefined, day: undefined, adKey: undefined },
                    });
            }
            // Só insere códigos novos: um ajuste já existente (e possivelmente editado) nunca é sobrescrito.
            if (newAdjustments.length > 0) {
                await tx.insert(adsAdjustments).values(newAdjustments.map((row) => ({ userId, importId, ...row }))).onConflictDoNothing();
            }
            return importId;
        });
    }

    async listImports(userId: string, limit: number): Promise<AdsImportRecord[]> {
        const rows = await this.db.select().from(adsImports).where(eq(adsImports.userId, userId)).orderBy(desc(adsImports.createdAt)).limit(limit);
        return rows.map((row) => ({
            id: row.id, filename: row.filename, rowsDaily: row.rowsDaily, rowsAdjustments: row.rowsAdjustments,
            summary: (row.summary as Record<string, unknown> | null) ?? null, createdAt: row.createdAt, undoneAt: row.undoneAt,
        }));
    }

    async undoImport(userId: string, importId: string): Promise<{ removed: number; restored: number } | null | "later_import_exists"> {
        return this.db.transaction(async (tx) => {
            const [record] = await tx.select().from(adsImports).where(and(eq(adsImports.id, importId), eq(adsImports.userId, userId)));
            if (!record || record.undoneAt) return null;
            // Só a importação mais recente ainda ativa pode ser desfeita: uma mais nova pode ter mudado as mesmas linhas.
            const [later] = await tx
                .select({ id: adsImports.id })
                .from(adsImports)
                .where(and(eq(adsImports.userId, userId), gt(adsImports.createdAt, record.createdAt), isNull(adsImports.undoneAt)))
                .limit(1);
            if (later) return "later_import_exists" as const;
            // 1) devolve o que a importação mudou, a partir das versões guardadas
            const restored = await tx.execute(sql`
                WITH rev AS (
                    SELECT * FROM ads_daily_revisions WHERE user_id = ${userId} AND revised_by_import_id = ${importId}::uuid
                ), upd AS (
                    UPDATE ads_daily d SET campaign = r.campaign, roas_target = r.roas_target, paused = r.paused, keyword = r.keyword,
                        page = r.page, position = r.position, invest_cents = r.invest_cents, revenue_cents = r.revenue_cents,
                        units_ads = r.units_ads, units_organic = r.units_organic, margin_cents = r.margin_cents, note = r.note,
                        source = r.source, is_partial = r.is_partial, collected_at = r.collected_at, import_id = r.import_id
                    FROM rev r WHERE d.user_id = r.user_id AND d.day = r.day AND d.ad_key = r.ad_key
                    RETURNING d.day
                ), del AS (DELETE FROM ads_daily_revisions WHERE user_id = ${userId} AND revised_by_import_id = ${importId}::uuid)
                SELECT count(*)::int AS n FROM upd`);
            // 2) apaga o que a importação criou (o que sobrou com o import_id dela)
            const removed = await tx.execute(sql`
                WITH gone AS (DELETE FROM ads_daily WHERE user_id = ${userId} AND import_id = ${importId}::uuid RETURNING 1)
                SELECT count(*)::int AS n FROM gone`);
            await tx.delete(adsAdjustments).where(and(eq(adsAdjustments.userId, userId), eq(adsAdjustments.importId, importId)));
            await tx.update(adsImports).set({ undoneAt: new Date() }).where(eq(adsImports.id, importId));
            return {
                removed: Number((removed.rows[0] as { n: number }).n),
                restored: Number((restored.rows[0] as { n: number }).n),
            };
        });
    }

    async getAdMap(userId: string): Promise<Map<string, string>> {
        const rows = await this.db.select().from(adsAdMap).where(eq(adsAdMap.userId, userId));
        return new Map(rows.map((row) => [row.adKey, row.mlb]));
    }

    async setAdMapping(userId: string, adKey: string, mlb: string | null): Promise<void> {
        if (mlb === null) {
            await this.db.delete(adsAdMap).where(and(eq(adsAdMap.userId, userId), eq(adsAdMap.adKey, adKey)));
            return;
        }
        await this.db
            .insert(adsAdMap)
            .values({ userId, adKey, mlb })
            .onConflictDoUpdate({ target: [adsAdMap.userId, adsAdMap.adKey], set: { mlb, updatedAt: new Date() } });
    }
}
