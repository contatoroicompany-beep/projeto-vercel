// drizzle.config.ts
import "dotenv/config";
import { defineConfig } from "drizzle-kit";

export default defineConfig({
    schema: "./src/infra/db/drizzle/schema.ts",
    out: "./drizzle/migrations",
    dialect: "postgresql",
    // NOTE: this does NOT stop `drizzle-kit generate` from emitting DDL for
    // the `auth` schema — schemaFilter only applies to push/pull/introspect,
    // never generate (confirmed by reading drizzle-kit's source). The actual
    // protection against auth.* DDL leaking into our migrations is
    // scripts/strip-auth-schema-ddl.mjs, run automatically by
    // `npm run db:generate`. Kept here because push/pull/introspect still
    // respect it, should we ever use those commands against a real Supabase
    // project.
    schemaFilter: ["public"],
    dbCredentials: {
        url: process.env.DATABASE_URL!,
    },
});
