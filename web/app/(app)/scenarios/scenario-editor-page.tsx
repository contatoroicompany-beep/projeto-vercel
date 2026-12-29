import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getListingSheets, getSalesStats, type Scenario } from "@/lib/api-client";
import { curveA } from "@/lib/abc-curve";
import { loadAllListings, requireApiConfig, settle } from "@/lib/server/api";
import { ScenarioEditor, type PickerListing } from "@/components/scenarios/scenario-editor";
import { PageHeader } from "@/components/ui/page-header";

/** Shared server loader for /scenarios/new and /scenarios/[id]. */
export async function ScenarioEditorPage({ scenario }: { scenario: Scenario | null }) {
    const config = await requireApiConfig();
    const [catalog, sheetList, stats] = await Promise.all([
        loadAllListings(config),
        settle(getListingSheets(config)),
        settle(getSalesStats(config)),
    ]);
    const completeMlbs = new Set((sheetList?.sheets ?? []).filter((sheet) => sheet.missing.length === 0).map((sheet) => sheet.mlb));
    const statsByMlb = new Map((stats ?? []).map((entry) => [entry.mlb, entry]));

    const listings: PickerListing[] =
        catalog.status === "ok"
            ? catalog.listings.map((listing) => ({
                  mlb: listing.mlb,
                  title: listing.title,
                  thumbnail: listing.thumbnail ?? null,
                  price: listing.price,
                  hasCost: completeMlbs.has(listing.mlb),
                  units: statsByMlb.get(listing.mlb)?.units ?? 0,
              }))
            : [];
    const notice =
        catalog.status === "not_linked"
            ? "Conecte sua conta do Mercado Livre para escolher anúncios."
            : catalog.status === "upstream_error"
              ? "O Mercado Livre não respondeu — a lista de anúncios pode estar incompleta. Tente recarregar."
              : catalog.total === 0
                ? "A conta do Mercado Livre conectada não tem anúncios ativos. Se você entrou com uma conta de colaborador ou pessoal, reconecte com a conta principal da loja em Configurações."
                : catalog.unavailable > 0
                ? `${catalog.unavailable} anúncio(s) não puderam ser carregados agora.`
                : null;

    return (
        <>
            <PageHeader
                eyebrow={
                    <Link href="/scenarios" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
                        <ArrowLeft aria-hidden className="size-4" />
                        Cenários
                    </Link>
                }
                title={scenario ? scenario.name : "Criar cenário"}
                description={
                    scenario
                        ? "Ajuste o nome, a situação e os anúncios deste cenário."
                        : "Dê um nome e escolha os anúncios que a automação vai gerenciar."
                }
            />
            <ScenarioEditor
                scenarioId={scenario?.id ?? null}
                initialName={scenario?.name ?? ""}
                initialActive={scenario?.active ?? true}
                initialSelection={scenario?.mlbFilter ?? []}
                listings={listings}
                listingsNotice={notice}
                curveAMlbs={curveA(
                    listings.map((listing) => ({ mlb: listing.mlb, revenue: statsByMlb.get(listing.mlb)?.revenue ?? 0 })),
                )}
            />
        </>
    );
}
