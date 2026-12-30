// src/infra/db/drizzle/schema.ts
import { sql } from "drizzle-orm";
import {
    bigserial,
    date,
    boolean,
    index,
    integer,
    jsonb,
    numeric,
    pgSchema,
    pgTable,
    text,
    timestamp,
    unique,
    uuid,
} from "drizzle-orm/pg-core";
import type { QueueItemStatus } from "../../../core/ports/queue-repository.js";
import type { ActionLogBranch, ActionLogAction } from "../../../core/ports/audit-log-repository.js";
import type { SweepRunStatus } from "../../../core/ports/sweep-run-repository.js";

// Reference-only: the real table lives in Supabase's `auth` schema (or our
// local Docker shim, see docker/postgres-test/init.sql) — it exists purely to
// give the foreign keys below a typed target. Note: `drizzle.config.ts`'s
// schemaFilter: ["public"] does NOT stop `drizzle-kit generate` from emitting
// DDL for this table (schemaFilter only applies to push/pull/introspect).
// The actual protection is scripts/strip-auth-schema-ddl.mjs, which
// `npm run db:generate` runs automatically after `drizzle-kit generate` to
// strip any CREATE/ALTER/DROP TABLE statement targeting "auth".*.
const authSchema = pgSchema("auth");
export const authUsers = authSchema.table(
    "users",{
        id: uuid("id").primaryKey(),
    }
);

export const mlApiCredentials = pgTable(
    "ml_api_credentials", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        // Many credentials per app-user — a library, not a 1:1 relationship
        // like ml_accounts.userId.
        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // User-chosen name to tell their own ML apps apart in the UI.
        label: text("label")
            .notNull(),

        // Public identifier of the ML app — not sensitive on its own.
        clientId: text("client_id")
            .notNull(),

        // Encrypted at the DrizzleMLCredentialsRepository boundary via
        // src/infra/crypto/token-cipher.ts — never plaintext here.
        clientSecret: text("client_secret")
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

export const mlAccounts = pgTable(
    "ml_accounts", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        // A store can sell through several Mercado Livre accounts (e.g. two
        // brands); each is one row, unique per (user, ML seller id) — the
        // rotating refresh_token is still upserted atomically on that pair.
        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // Which ml_api_credentials row produced this connection — needed to
        // resolve the matching client_id/secret on refresh (ADR-0013).
        // ON DELETE RESTRICT: deleting a credential in use by the active
        // connection must fail explicitly, never silently orphan it.
        credentialId: uuid("credential_id")
            .notNull()
            .references(() => mlApiCredentials.id, { onDelete: "restrict" }),

        mlUserId: text("ml_user_id")
            .notNull(),

        // The seller's ML nickname, shown to tell accounts apart.
        nickname: text("nickname"),

        // Newest order date imported for this account; its next sync continues from here.
        salesSyncedThrough: timestamp("sales_synced_through", { withTimezone: true }),

        accessToken: text("access_token")
            .notNull(),

        refreshToken: text("refresh_token")
            .notNull(),

        expiresAt: timestamp("expires_at", { withTimezone: true })
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("ml_accounts_user_ml_user_key")
        .on(table.userId, table.mlUserId),
    ],
);

export const scenarios = pgTable(
    "scenarios", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        name: text("name")
            .notNull(),

        active: boolean("active")
            .notNull()
            .default(true),

        mlbFilter: text("mlb_filter")
            .array()
            .notNull()
            .default(sql`'{}'::text[]`),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

export const productCosts = pgTable(
    "product_costs", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        mlb: text("mlb")
            .notNull(),

        category: text("category")
            .notNull(),

        finalCost: numeric("final_cost", { precision: 12, scale: 2 })
            .notNull(),

        shippingCost: numeric("shipping_cost", { precision: 12, scale: 2 })
            .notNull(),

        shippingTaxCredit: numeric("shipping_tax_credit", { precision: 12, scale: 2 })
            .notNull()
            .default("0"),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("product_costs_user_mlb_key")
        .on(table.userId, table.mlb)
    ],
);

export const pricingParameters = pgTable(
    "pricing_parameters", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // null = user's global default (fallback when no category-specific
        // row exists). Uniqueness for both cases is enforced by two partial
        // unique indexes in the custom migration, not here — Postgres
        // treats NULL as distinct from itself in a plain UNIQUE constraint,
        // so UNIQUE(user_id, category) would not stop two global rows.
        category: text("category"),

        commissionRate: numeric("commission_rate", { precision: 5, scale: 4 })
            .notNull(),

        commissionCreditRate: numeric("commission_credit_rate", { precision: 5, scale: 4 })
            .notNull(),

        salesTaxRate: numeric("sales_tax_rate", { precision: 5, scale: 4 })
            .notNull(),

        floorMarginPct: numeric("floor_margin_pct", { precision: 5, scale: 4 })
            .notNull(),

        targetMarginPct: numeric("target_margin_pct", { precision: 5, scale: 4 })
            .notNull(),

        formulaVersion: text("formula_version")
            .notNull()
            .default("v1"),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

export const sweepRuns = pgTable(
    "sweep_runs", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        status: text("status")
            .$type<SweepRunStatus>()
            .notNull()
            .default("running"),

        totals: jsonb("totals")
            .notNull()
            .default(sql`'{}'::jsonb`),

        startedAt: timestamp("started_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        finishedAt: timestamp("finished_at", { withTimezone: true }),
    }
);

export const sweepQueue = pgTable(
    "sweep_queue", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        sweepId: uuid("sweep_id")
            .notNull()
            .references(() => sweepRuns.id, { onDelete: "cascade" }),

        scenarioId: uuid("scenario_id")
            .notNull()
            .references(() => scenarios.id, { onDelete: "cascade" }),

        mlb: text("mlb")
            .notNull(),

        status: text("status")
            .$type<QueueItemStatus>()
            .notNull()
            .default("pending"),

        attempts: integer("attempts")
            .notNull()
            .default(0),

        lastError: text("last_error"),

        claimedAt: timestamp("claimed_at", { withTimezone: true }),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        index("sweep_queue_status_sweep_idx").on(table.status, table.sweepId),
    ],
);

export const actionLog = pgTable(
    "action_log", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        sweepId: uuid("sweep_id")
            .references(() => sweepRuns.id, { onDelete: "set null" }),

        scenarioId: uuid("scenario_id")
            .references(() => scenarios.id, { onDelete: "set null" }),

        mlb: text("mlb")
            .notNull(),

        branch: text("branch")
            .$type<ActionLogBranch>()
            .notNull(),

        action: text("action")
            .$type<ActionLogAction>()
            .notNull(),

        reason: text("reason")
            .notNull(),

        request: jsonb("request"),

        response: jsonb("response"),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

/**
 * One sold line (order × listing) imported from Mercado Livre's orders API. Per-listing
 * history — average price, commission, freight, curve — is aggregated from here, so it never
 * goes stale and replaces the seller's spreadsheet. Money columns hold reais per unit.
 */
export const mlOrderLines = pgTable(
    "ml_order_lines", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        orderId: text("order_id")
            .notNull(),

        // The ML seller (account) the sale came through.
        mlUserId: text("ml_user_id"),

        mlb: text("mlb")
            .notNull(),

        sku: text("sku"),

        title: text("title"),

        categoryId: text("category_id"),

        listingType: text("listing_type"),

        quantity: integer("quantity")
            .notNull(),

        unitPrice: numeric("unit_price", { precision: 12, scale: 2 })
            .notNull(),

        saleFee: numeric("sale_fee", { precision: 12, scale: 2 })
            .notNull(),

        shipmentId: text("shipment_id"),

        // null = not fetched yet (only a recent sample per listing is fetched).
        freightUnit: numeric("freight_unit", { precision: 12, scale: 2 }),

        orderedAt: timestamp("ordered_at", { withTimezone: true })
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("ml_order_lines_user_order_mlb_key")
        .on(table.userId, table.orderId, table.mlb),
        index("ml_order_lines_user_mlb_ordered_idx").on(table.userId, table.mlb, table.orderedAt),
    ],
);

/** How far each user's order import has progressed, so every run resumes where the last stopped. */
export const salesSyncState = pgTable(
    "sales_sync_state", {
        userId: uuid("user_id")
            .primaryKey()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // date_created of the newest order imported; the next run continues from here.
        syncedThrough: timestamp("synced_through", { withTimezone: true }),

        lastRunAt: timestamp("last_run_at", { withTimezone: true }),

        lastError: text("last_error"),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

/** Global cache of ML category paths ("Esportes e Fitness / … / Steps"). Not user data. */
export const mlCategories = pgTable(
    "ml_categories", {
        categoryId: text("category_id")
            .primaryKey(),

        pathName: text("path_name")
            .notNull(),

        fetchedAt: timestamp("fetched_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

/**
 * The seller's product catalog, keyed by SKU (stored trimmed and upper-cased). Replaces the
 * Mercado Turbo SKU registry: cost and tax per SKU, plus the warehouse stock of that SKU.
 * One SKU can back several listings; a kit SKU can be made of component SKUs.
 */
export const products = pgTable(
    "products", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        sku: text("sku")
            .notNull(),

        name: text("name"),

        // EAN/GTIN printed on the package — accepted by the picking scanner besides the SKU.
        gtin: text("gtin"),

        // Reais per unit; null = not informed yet.
        cost: numeric("cost", { precision: 12, scale: 2 }),

        // Fraction of the sale price (0.1120 = 11.20%); null = use the pricing rule's tax.
        taxRate: numeric("tax_rate", { precision: 5, scale: 4 }),

        stockQty: integer("stock_qty")
            .notNull()
            .default(0),

        minStock: integer("min_stock"),

        location: text("location"),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("products_user_sku_key")
        .on(table.userId, table.sku),
    ],
);

/** Kit composition: selling one kit SKU consumes `quantity` units of each component SKU. */
export const productComponents = pgTable(
    "product_components", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        kitSku: text("kit_sku")
            .notNull(),

        componentSku: text("component_sku")
            .notNull(),

        quantity: integer("quantity")
            .notNull(),
    },

    (table) => [
        unique("product_components_user_kit_component_key")
        .on(table.userId, table.kitSku, table.componentSku),
    ],
);

/** Every stock change, signed, with the balance it left — the stock audit trail. */
export const stockMovements = pgTable(
    "stock_movements", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        sku: text("sku")
            .notNull(),

        // Signed: entries positive, exits negative.
        quantity: integer("quantity")
            .notNull(),

        // "entrada" | "ajuste" | "separacao" | "estorno"
        kind: text("kind")
            .notNull(),

        // e.g. the ML order id for a picking exit.
        reference: text("reference"),

        note: text("note"),

        balanceAfter: integer("balance_after")
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        index("stock_movements_user_sku_created_idx").on(table.userId, table.sku, table.createdAt),
    ],
);

/** An order confirmed at the picking station (scanned, stock taken, label issued). */
export const pickingRecords = pgTable(
    "picking_records", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        orderId: text("order_id")
            .notNull(),

        shipmentId: text("shipment_id"),

        pickedBy: text("picked_by"),

        labelPrintedAt: timestamp("label_printed_at", { withTimezone: true }),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("picking_records_user_order_key")
        .on(table.userId, table.orderId),
    ],
);

/** Operating expenses typed in by the seller, per month, for the DRE. */
export const expenses = pgTable(
    "expenses", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // First day of the month the expense belongs to.
        month: date("month")
            .notNull(),

        category: text("category")
            .notNull(),

        description: text("description"),

        amount: numeric("amount", { precision: 12, scale: 2 })
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        index("expenses_user_month_idx").on(table.userId, table.month),
    ],
);

/** Lines of an imported Mercado Pago account statement (CSV), de-duplicated by content hash. */
export const mpStatementLines = pgTable(
    "mp_statement_lines", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        lineHash: text("line_hash")
            .notNull(),

        releaseDate: date("release_date")
            .notNull(),

        description: text("description")
            .notNull(),

        referenceId: text("reference_id"),

        // Signed reais: credits positive, debits negative.
        amount: numeric("amount", { precision: 12, scale: 2 })
            .notNull(),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("mp_statement_lines_user_hash_key")
        .on(table.userId, table.lineHash),
    ],
);

/**
 * The listing's own sheet ("CPF do anúncio"): everything the margin of one MLB depends on that
 * the seller decides — tax and margin targets are always per listing (no global or category
 * rule), plus what ML told us about it (type, SKU, fee) the last time it was synced.
 */
export const listingSettings = pgTable(
    "listing_settings", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        mlb: text("mlb")
            .notNull(),

        // Synced from ML (overwritten on every sync).
        // The ML seller (account) that owns the listing — whose token acts on it.
        mlUserId: text("ml_user_id"),

        title: text("title"),

        sku: text("sku"),

        // gold_special = Clássico, gold_pro = Premium.
        listingType: text("listing_type"),

        categoryId: text("category_id"),

        price: numeric("price", { precision: 12, scale: 2 }),

        // Selling fee quoted by ML for this price/type/category, as a fraction of the price —
        // only used while the listing has no sales to observe the real fee from.
        mlFeeRate: numeric("ml_fee_rate", { precision: 5, scale: 4 }),

        syncedAt: timestamp("synced_at", { withTimezone: true }),

        // Set by the seller; null = not informed (the listing goes to review).
        taxRate: numeric("tax_rate", { precision: 5, scale: 4 }),

        floorMarginPct: numeric("floor_margin_pct", { precision: 5, scale: 4 }),

        targetMarginPct: numeric("target_margin_pct", { precision: 5, scale: 4 }),

        // Per unit sold, on top of the composition cost (packaging, labels…).
        extraCost: numeric("extra_cost", { precision: 12, scale: 2 })
            .notNull()
            .default("0"),

        // Per unit; null = use the average freight of the listing's sales.
        freightOverride: numeric("freight_override", { precision: 12, scale: 2 }),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("listing_settings_user_mlb_key")
        .on(table.userId, table.mlb),
    ],
);

/** What one sale of an MLB is made of: `quantity` units of each SKU. Empty = its own SKU × 1. */
export const listingComponents = pgTable(
    "listing_components", {
        id: bigserial("id", { mode: "number" })
            .primaryKey(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        mlb: text("mlb")
            .notNull(),

        sku: text("sku")
            .notNull(),

        quantity: integer("quantity")
            .notNull(),
    },

    (table) => [
        unique("listing_components_user_mlb_sku_key")
        .on(table.userId, table.mlb, table.sku),
    ],
);

/**
 * How the seller's warehouse works, for the capacity × demand view: the stations an order
 * goes through (people, hours, pace) and the daily pickup cutoff. One row per user.
 */
export const operationSettings = pgTable(
    "operation_settings", {
        userId: uuid("user_id")
            .primaryKey()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // [{ key, label, people, hoursPerDay, ordersPerPersonHour }]
        stations: jsonb("stations")
            .notNull(),

        // "HH:MM", São Paulo time; null = not informed.
        pickupCutoff: text("pickup_cutoff"),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

/** AI usage per user and month: the monthly cap and the cost report read it. */
export const aiUsage = pgTable(
    "ai_usage", {
        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        // First day of the month (São Paulo).
        month: date("month")
            .notNull(),

        calls: integer("calls")
            .notNull()
            .default(0),

        inputTokens: integer("input_tokens")
            .notNull()
            .default(0),

        outputTokens: integer("output_tokens")
            .notNull()
            .default(0),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    },

    (table) => [
        unique("ai_usage_user_month_key")
        .on(table.userId, table.month),
    ],
);

/**
 * Long-lived tokens of the browser extension, one per browser it was connected on. Only the
 * SHA-256 of a token is stored; the token itself is shown once and can be revoked any time.
 */
export const extensionTokens = pgTable(
    "extension_tokens", {
        id: uuid("id")
            .primaryKey()
            .defaultRandom(),

        userId: uuid("user_id")
            .notNull()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        tokenHash: text("token_hash")
            .notNull()
            .unique(),

        label: text("label"),

        createdAt: timestamp("created_at", { withTimezone: true })
            .notNull()
            .defaultNow(),

        lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
    }
);

/**
 * Controles de escrita automática por conta: o automático nasce desligado (sem linha = desligado),
 * a parada geral interrompe tudo e há um limite diário de entradas.
 */
export const accountControls = pgTable(
    "account_controls", {
        userId: uuid("user_id")
            .primaryKey()
            .references(() => authUsers.id, { onDelete: "cascade" }),

        autoEnabled: boolean("auto_enabled")
            .notNull()
            .default(false),

        stopAll: boolean("stop_all")
            .notNull()
            .default(false),

        dailyLimit: integer("daily_limit")
            .notNull()
            .default(20),

        stoppedAt: timestamp("stopped_at", { withTimezone: true }),

        stoppedReason: text("stopped_reason"),

        // Vagas de entrada automática já reservadas no dia (fuso de São Paulo). A reserva é
        // atômica: duas varreduras juntas nunca passam do limite.
        autoCount: integer("auto_count")
            .notNull()
            .default(0),

        autoCountDay: date("auto_count_day"),

        updatedAt: timestamp("updated_at", { withTimezone: true })
            .notNull()
            .defaultNow(),
    }
);

/** Publicidade: uma linha por anúncio por dia. Substitui a planilha de acompanhamento. */
export const adsImports = pgTable(
    "ads_imports", {
        id: uuid("id").primaryKey().defaultRandom(),
        userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
        filename: text("filename"),
        rowsDaily: integer("rows_daily").notNull().default(0),
        rowsAdjustments: integer("rows_adjustments").notNull().default(0),
        summary: jsonb("summary"),
        createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
        undoneAt: timestamp("undone_at", { withTimezone: true }),
    }
);

export const adsDaily = pgTable(
    "ads_daily", {
        userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
        day: date("day").notNull(),
        adKey: text("ad_key").notNull(),
        campaign: text("campaign"),
        roasTarget: numeric("roas_target", { precision: 6, scale: 2 }),
        paused: boolean("paused").notNull().default(false),
        keyword: text("keyword"),
        page: integer("page"),
        position: integer("position"),
        investCents: integer("invest_cents").notNull().default(0),
        revenueCents: integer("revenue_cents").notNull().default(0),
        unitsAds: integer("units_ads").notNull().default(0),
        unitsOrganic: integer("units_organic"),
        marginCents: integer("margin_cents"),
        note: text("note"),
        source: text("source").notNull().default("import"),
        isPartial: boolean("is_partial").notNull().default(false),
        collectedAt: timestamp("collected_at", { withTimezone: true }).notNull().defaultNow(),
        importId: uuid("import_id").references(() => adsImports.id, { onDelete: "set null" }),
    },
    (table) => [
        unique("ads_daily_pk").on(table.userId, table.day, table.adKey),
        index("ads_daily_user_day_idx").on(table.userId, table.day),
    ]
);

export const adsDailyRevisions = pgTable(
    "ads_daily_revisions", {
        id: bigserial("id", { mode: "number" }).primaryKey(),
        userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
        day: date("day").notNull(),
        adKey: text("ad_key").notNull(),
        campaign: text("campaign"),
        roasTarget: numeric("roas_target", { precision: 6, scale: 2 }),
        paused: boolean("paused").notNull().default(false),
        keyword: text("keyword"),
        page: integer("page"),
        position: integer("position"),
        investCents: integer("invest_cents").notNull(),
        revenueCents: integer("revenue_cents").notNull(),
        unitsAds: integer("units_ads").notNull(),
        unitsOrganic: integer("units_organic"),
        marginCents: integer("margin_cents"),
        note: text("note"),
        source: text("source").notNull(),
        isPartial: boolean("is_partial").notNull(),
        collectedAt: timestamp("collected_at", { withTimezone: true }).notNull(),
        importId: uuid("import_id"),
        revisedAt: timestamp("revised_at", { withTimezone: true }).notNull().defaultNow(),
        revisedByImportId: uuid("revised_by_import_id"),
    }
);

export const adsAdjustments = pgTable(
    "ads_adjustments", {
        userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
        code: text("code").notNull(),
        day: date("day"),
        target: text("target"),
        change: text("change"),
        hypothesis: text("hypothesis"),
        expected: text("expected"),
        rollback: text("rollback"),
        beforeText: text("before_text"),
        reviewOn: date("review_on"),
        afterText: text("after_text"),
        result: text("result"),
        learning: text("learning"),
        status: text("status"),
        importId: uuid("import_id").references(() => adsImports.id, { onDelete: "set null" }),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [unique("ads_adjustments_pk").on(table.userId, table.code)]
);

export const adsAdMap = pgTable(
    "ads_ad_map", {
        userId: uuid("user_id").notNull().references(() => authUsers.id, { onDelete: "cascade" }),
        adKey: text("ad_key").notNull(),
        mlb: text("mlb").notNull(),
        updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
    },
    (table) => [unique("ads_ad_map_pk").on(table.userId, table.adKey)]
);
