-- Publicidade: histórico diário por anúncio (substitui a planilha), registro de ajustes e importações.
-- Aplicar manualmente no Supabase (produção) após revisão. Só cria tabelas novas.
CREATE TABLE IF NOT EXISTS "ads_imports" (
    "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    "user_id" uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "filename" text,
    "rows_daily" integer NOT NULL DEFAULT 0,
    "rows_adjustments" integer NOT NULL DEFAULT 0,
    "summary" jsonb,
    "created_at" timestamptz NOT NULL DEFAULT now(),
    "undone_at" timestamptz
);
CREATE TABLE IF NOT EXISTS "ads_daily" (
    "user_id" uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "day" date NOT NULL,
    "ad_key" text NOT NULL,
    "campaign" text,
    "roas_target" numeric(6,2),
    "paused" boolean NOT NULL DEFAULT false,
    "keyword" text,
    "page" integer,
    "position" integer,
    "invest_cents" integer NOT NULL DEFAULT 0 CHECK ("invest_cents" >= 0),
    "revenue_cents" integer NOT NULL DEFAULT 0 CHECK ("revenue_cents" >= 0),
    "units_ads" integer NOT NULL DEFAULT 0 CHECK ("units_ads" >= 0),
    "units_organic" integer,
    "margin_cents" integer,
    "note" text,
    "source" text NOT NULL DEFAULT 'import',
    "is_partial" boolean NOT NULL DEFAULT false,
    "collected_at" timestamptz NOT NULL DEFAULT now(),
    "import_id" uuid REFERENCES ads_imports(id) ON DELETE SET NULL,
    PRIMARY KEY ("user_id", "day", "ad_key")
);
CREATE INDEX IF NOT EXISTS "ads_daily_user_day_idx" ON "ads_daily" ("user_id", "day");
-- O Mercado Livre revisa gastos passados: a versão anterior fica guardada.
CREATE TABLE IF NOT EXISTS "ads_daily_revisions" (
    "id" bigserial PRIMARY KEY,
    "user_id" uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "day" date NOT NULL,
    "ad_key" text NOT NULL,
    "campaign" text,
    "roas_target" numeric(6,2),
    "paused" boolean NOT NULL DEFAULT false,
    "keyword" text,
    "page" integer,
    "position" integer,
    "invest_cents" integer NOT NULL,
    "revenue_cents" integer NOT NULL,
    "units_ads" integer NOT NULL,
    "units_organic" integer,
    "margin_cents" integer,
    "note" text,
    "source" text NOT NULL,
    "is_partial" boolean NOT NULL,
    "collected_at" timestamptz NOT NULL,
    "import_id" uuid,
    "revised_at" timestamptz NOT NULL DEFAULT now(),
    "revised_by_import_id" uuid
);
CREATE INDEX IF NOT EXISTS "ads_daily_revisions_lookup_idx" ON "ads_daily_revisions" ("user_id", "day", "ad_key");
CREATE TABLE IF NOT EXISTS "ads_adjustments" (
    "user_id" uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "code" text NOT NULL,
    "day" date,
    "target" text,
    "change" text,
    "hypothesis" text,
    "expected" text,
    "rollback" text,
    "before_text" text,
    "review_on" date,
    "after_text" text,
    "result" text,
    "learning" text,
    "status" text,
    "import_id" uuid REFERENCES ads_imports(id) ON DELETE SET NULL,
    "updated_at" timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY ("user_id", "code")
);
-- Vínculo do nome do anúncio na planilha com o código do Mercado Livre (para o ROAS de equilíbrio).
CREATE TABLE IF NOT EXISTS "ads_ad_map" (
    "user_id" uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    "ad_key" text NOT NULL,
    "mlb" text NOT NULL,
    "updated_at" timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY ("user_id", "ad_key")
);
ALTER TABLE "ads_imports" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ads_daily" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ads_daily_revisions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ads_adjustments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ads_ad_map" ENABLE ROW LEVEL SECURITY;
