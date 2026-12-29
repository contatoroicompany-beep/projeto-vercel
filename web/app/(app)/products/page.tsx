import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, Package } from "lucide-react";
import { getProducts } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";
import { ProductsTable } from "@/components/products/products-table";
import { MetricCard } from "@/components/ui/metric-card";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Produtos" };

export default async function ProductsPage() {
    const products = await withSession((c) => getProducts(c));
    const withCost = products.filter((product) => product.effectiveCost !== null).length;

    return (
        <>
            <PageHeader
                title="Produtos"
                description="Seu catálogo por SKU: custo, imposto e estoque. O custo de um SKU vale para todos os anúncios dele."
            />
            <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <MetricCard label="SKUs" value={products.length} icon={Package} tone="info" context="no catálogo" />
                <MetricCard label="Com custo" value={withCost} icon={CheckCircle2} tone="success" context="entram no lucro e na automação" />
                <MetricCard label="Sem custo" value={products.length - withCost} icon={AlertTriangle} tone="warning" context="lucro dessas vendas fica em aberto" />
            </div>
            <ProductsTable products={products} />
        </>
    );
}
