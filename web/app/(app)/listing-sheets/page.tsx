import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, IdCard } from "lucide-react";
import { getListingSheets, getProducts } from "@/lib/api-client";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { SheetsTable } from "@/components/listing-sheets/sheets-table";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Fichas dos anúncios" };

export default async function ListingSheetsPage({ searchParams }: { searchParams: Promise<{ mlb?: string }> }) {
    const { mlb } = await searchParams;
    const config = await requireApiConfig();
    const [{ sheets, lastSyncedAt }, products] = await Promise.all([
        withSession((c) => getListingSheets(c)),
        settle(getProducts(config)),
    ]);
    const complete = sheets.filter((sheet) => sheet.missing.length === 0).length;

    return (
        <>
            <PageHeader
                title="Fichas dos anúncios"
                description="Cada anúncio (MLB) tem a própria ficha: composição, imposto e margem. Nenhuma regra global ou por categoria — a automação usa exatamente o que está aqui."
            />
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <MetricCard label="Anúncios" value={sheets.length} icon={IdCard} tone="info" context="com ficha, vendas ou custo" />
                <MetricCard label="Fichas completas" value={complete} icon={CheckCircle2} tone="success" context="entram na automação" />
                <MetricCard
                    label="Incompletas"
                    value={sheets.length - complete}
                    icon={AlertTriangle}
                    tone="warning"
                    context="vão para revisão até completar"
                />
            </div>
            <SheetsTable
                initialMlb={mlb?.trim().toUpperCase() ?? null}
                sheets={sheets}
                lastSyncedAt={lastSyncedAt}
                skus={(products ?? []).map((product) => ({ sku: product.sku, name: product.name, cost: product.cost }))} />
        </>
    );
}
