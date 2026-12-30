-- Controles de escrita automática por conta. Aplicar manualmente no Supabase (produção) após revisão.
-- Sem linha = automático desligado. Nenhum dado existente é alterado.
CREATE TABLE IF NOT EXISTS "account_controls" (
    "user_id" uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    "auto_enabled" boolean NOT NULL DEFAULT false,
    "stop_all" boolean NOT NULL DEFAULT false,
    "daily_limit" integer NOT NULL DEFAULT 20 CHECK ("daily_limit" >= 0),
    "stopped_at" timestamptz,
    "stopped_reason" text,
    "auto_count" integer NOT NULL DEFAULT 0 CHECK ("auto_count" >= 0),
    "auto_count_day" date,
    "updated_at" timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE "account_controls" ENABLE ROW LEVEL SECURITY;
