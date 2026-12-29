import type { Metadata } from "next";
import Link from "next/link";
import { PlugZap, Store, TriangleAlert } from "lucide-react";
import {
    ApiClientError,
    getAllScenarios,
    getCurrentMargins,
    getMlItems,
    type ActiveListingsPage,
} from "@/lib/api-client";
import { hasNextPage, pageRangeLabel, parsePageParam } from "@/lib/ml-items/pagination";
import { requireApiConfig, settle } from "@/lib/server/api";
import { redirect } from "next/navigation";
import { ListingsTable, type ListingRow } from "@/components/listings/listings-table";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { Pagination } from "@/components/ui/pagination";

export const metadata: Metadata = { title: "Anúncios" };

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export default async function MlItemsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const config = await requireApiConfig();
    const page = parsePageParam(firstValue((await searchParams).page));

    let data: ActiveListingsPage;
    try {
        data = await getMlItems(config, page);
    } catch (error) {
        if (!(error instanceof ApiClientError)) throw error;
        if (error.status === 401) redirect("/login");
        if (error.status === 409) {
            return (
                <>
                    <PageHeader title="Anúncios" description="Seus anúncios ativos no Mercado Livre." />
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <EmptyState
                            icon={PlugZap}
                            title="Conecte sua conta do Mercado Livre"
                            description="Para listar seus anúncios, autorize o acesso nas configurações."
                            action={
                                <Link href="/ml-account" className={buttonVariants()}>
                                    Conectar conta
                                </Link>
                            }
                        />
                    </div>
                </>
            );
        }
        if (error.status === 502) {
            return (
                <>
                    <PageHeader title="Anúncios" description="Seus anúncios ativos no Mercado Livre." />
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <EmptyState
                            icon={TriangleAlert}
                            title="O Mercado Livre não respondeu"
                            description="Tente novamente em instantes. Se persistir, reconecte a conta nas configurações."
                        />
                    </div>
                </>
            );
        }
        throw error;
    }

    const listings = data.listings.flatMap((entry) => (entry.status === "ok" ? [entry.listing] : []));
    const unavailable = data.listings.length - listings.length;
    const [margins, scenarios] = await Promise.all([
        settle(getCurrentMargins(listings.map((listing) => ({ mlb: listing.mlb, price: listing.price })), config)),
        settle(getAllScenarios(config)),
    ]);
    const marginByMlb = new Map((margins ?? []).map((margin) => [margin.mlb, margin]));

    const rows: ListingRow[] = listings.map((listing) => ({
        mlb: listing.mlb,
        title: listing.title,
        thumbnail: listing.thumbnail ?? null,
        price: listing.price,
        availableQuantity: listing.availableQuantity,
        permalink: listing.permalink,
        margin: marginByMlb.get(listing.mlb) ?? null,
        scenarioNames: (scenarios ?? []).filter((scenario) => scenario.mlbFilter.includes(listing.mlb)).map((scenario) => scenario.name),
    }));

    const rangeLabel = pageRangeLabel(data.page, data.pageSize, data.total);

    return (
        <>
            <PageHeader
                title="Anúncios"
                description="Veja a margem atual de cada anúncio e abra os detalhes para simular promoções."
            />
            {data.total === 0 ? (
                <div className="rounded-xl border border-line bg-surface shadow-card">
                    <EmptyState
                        icon={Store}
                        title="Nenhum anúncio ativo nesta conta"
                        description="O Mercado Livre não retornou anúncios ativos para a conta conectada. Se você autorizou com uma conta de colaborador ou pessoal, reconecte com a conta principal da loja."
                        action={
                            <Link href="/ml-account" className={buttonVariants({ variant: "outline" })}>
                                Ver conta conectada
                            </Link>
                        }
                    />
                </div>
            ) : (
                <div className="space-y-4">
                    {unavailable > 0 ? (
                        <p className="flex items-center gap-2 rounded-lg border border-warning/25 bg-warning-soft px-4 py-2.5 text-sm text-warning">
                            <TriangleAlert aria-hidden className="size-4 shrink-0" />
                            {unavailable} anúncio(s) desta página não puderam ser carregados agora.
                        </p>
                    ) : null}
                    <ListingsTable rows={rows} />
                    {rangeLabel ? (
                        <Pagination
                            label={`${rangeLabel} anúncios`}
                            previousHref={data.page > 1 ? `/ml-items?page=${data.page - 1}` : null}
                            nextHref={hasNextPage(data.page, data.pageSize, data.total) ? `/ml-items?page=${data.page + 1}` : null}
                        />
                    ) : null}
                </div>
            )}
        </>
    );
}
