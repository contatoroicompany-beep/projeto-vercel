import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft, Eye, Gift, IdCard, PlugZap, TriangleAlert } from "lucide-react";
import { ApiClientError, getMlItemPromotions, type PromotionPreview } from "@/lib/api-client";
import { formatBrl, formatPct } from "@/lib/format";
import { isValidMlb } from "@/lib/ml-items/mlb";
import { requireApiConfig } from "@/lib/server/api";
import { PromotionCard, UnclassifiedPromotionCard } from "@/components/listings/promotion-card";
import { StatusBadge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export async function generateMetadata({ params }: { params: Promise<{ mlb: string }> }): Promise<Metadata> {
    return { title: (await params).mlb };
}

function BackLink() {
    return (
        <Link href="/ml-items" className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-2 hover:text-ink">
            <ArrowLeft aria-hidden className="size-4" />
            Anúncios
        </Link>
    );
}

function InfoCard({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
                <h2 className="text-sm font-semibold text-ink">{title}</h2>
                {action}
            </div>
            <dl className="divide-y divide-line/70 px-5 py-1.5">{children}</dl>
        </section>
    );
}

function InfoRow({ label, value }: { label: string; value: React.ReactNode }) {
    return (
        <div className="flex items-baseline justify-between gap-4 py-2">
            <dt className="text-sm text-ink-2">{label}</dt>
            <dd className="tabular text-right text-sm font-medium text-ink">{value}</dd>
        </div>
    );
}

export default async function MlItemDetailPage({ params }: { params: Promise<{ mlb: string }> }) {
    const { mlb } = await params;
    if (!isValidMlb(mlb)) notFound();

    const config = await requireApiConfig();
    let preview: PromotionPreview;
    try {
        preview = await getMlItemPromotions(config, mlb);
    } catch (error) {
        if (!(error instanceof ApiClientError)) throw error;
        if (error.status === 401) redirect("/login");
        const notLinked = error.status === 409;
        if (notLinked || error.status === 502) {
            return (
                <>
                    <PageHeader title={mlb} eyebrow={<BackLink />} />
                    <div className="rounded-xl border border-line bg-surface shadow-card">
                        <EmptyState
                            icon={notLinked ? PlugZap : TriangleAlert}
                            title={notLinked ? "Conecte sua conta do Mercado Livre" : "O Mercado Livre não respondeu"}
                            description={
                                notLinked
                                    ? "A simulação precisa consultar as promoções da sua conta."
                                    : "Não foi possível consultar as promoções agora. Tente novamente em instantes."
                            }
                            action={
                                notLinked ? (
                                    <Link href="/ml-account" className={buttonVariants()}>
                                        Conectar conta
                                    </Link>
                                ) : undefined
                            }
                        />
                    </div>
                </>
            );
        }
        throw error;
    }

    const { item, candidates, classification } = preview;
    const classified = classification.status === "classified" ? classification : null;
    const pricing = classified?.pricing;
    const inputs = classified?.inputs;

    return (
        <>
            <PageHeader
                eyebrow={<BackLink />}
                title={item.title}
                description={
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="font-mono text-xs">{item.mlb}</span>
                        <span aria-hidden>·</span>
                        <span>{item.status === "active" ? "Anúncio ativo" : `Status: ${item.status}`}</span>
                    </span>
                }
                actions={
                    <Link href={`/listing-sheets?mlb=${item.mlb}`} className={buttonVariants({ variant: "outline" })}>
                        <IdCard aria-hidden />
                        {classification.status === "classified" ? "Editar ficha" : "Completar ficha"}
                    </Link>
                }
            />

            <p className="mb-6 flex items-center gap-2 rounded-lg border border-line bg-surface px-4 py-2.5 text-sm text-ink-2">
                <Eye aria-hidden className="size-4 shrink-0 text-brand-blue" />
                Simulação somente leitura: mostra o que a automação decidiria. Nada é enviado ao Mercado Livre.
            </p>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
                <div className="space-y-6">
                    <InfoCard title="Dados do anúncio">
                        <InfoRow label="Preço atual" value={formatBrl(item.price)} />
                        <InfoRow label="Estoque" value={item.availableQuantity} />
                        <InfoRow label="MLB" value={<span className="font-mono text-xs">{item.mlb}</span>} />
                        <InfoRow label="Promoções disponíveis" value={candidates.length} />
                    </InfoCard>

                    {inputs ? (
                        <InfoCard
                            title="Ficha do anúncio"
                            action={
                                <Link href={`/listing-sheets?mlb=${item.mlb}`} className="text-xs font-medium text-brand-blue hover:underline">
                                    Editar
                                </Link>
                            }
                        >
                            <InfoRow label="Custo por venda" value={formatBrl(inputs.productCost.finalCost)} />
                            <InfoRow label="Frete" value={formatBrl(inputs.productCost.shippingCost)} />
                            <InfoRow label="Comissão ML" value={formatPct(inputs.parameters.commissionRate)} />
                            <InfoRow label="Impostos" value={formatPct(inputs.parameters.salesTaxRate)} />
                            <InfoRow
                                label="Margem mín. / alvo"
                                value={`${formatPct(inputs.parameters.floorMarginPct)} / ${formatPct(inputs.parameters.targetMarginPct)}`}
                            />
                        </InfoCard>
                    ) : null}

                    {pricing?.status === "computed" && inputs ? (
                        <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                            <h2 className="text-sm font-semibold text-ink">Limite de segurança</h2>
                            <p className="tabular mt-3 text-2xl font-semibold tracking-tight text-ink">{formatBrl(pricing.minSafePrice)}</p>
                            <p className="mt-1 text-sm text-ink-2">
                                Preço mínimo que mantém a margem de {formatPct(inputs.parameters.floorMarginPct)}. Descontos de até{" "}
                                <span className="font-semibold text-ink">{formatPct(pricing.ceilingPct)}</span> são seguros.
                            </p>
                            <div className="mt-4 flex items-center justify-between border-t border-line pt-3 text-sm">
                                <span className="text-ink-2">Margem atual</span>
                                <span className="tabular font-semibold text-ink">{formatPct(pricing.currentMarginPct)}</span>
                            </div>
                        </section>
                    ) : null}
                    {pricing?.status === "floor_unreachable" ? (
                        <section className="rounded-xl border border-danger/25 bg-danger-soft p-5">
                            <StatusBadge status="risk" label="Piso inalcançável" />
                            <p className="mt-2 text-sm text-ink">
                                Comissão e impostos já consomem mais do que a margem mínima permite. Nenhum preço atinge o piso — revise
                                os parâmetros desta categoria.
                            </p>
                        </section>
                    ) : null}
                </div>

                <section aria-labelledby="simulation-title" className="min-w-0">
                    <h2 id="simulation-title" className="mb-3 text-[0.9375rem] font-semibold text-ink">
                        Simulação de margem
                    </h2>

                    {classification.status === "no_candidates" ? (
                        <div className="rounded-xl border border-line bg-surface shadow-card">
                            <EmptyState
                                icon={Gift}
                                title="Nenhuma promoção disponível agora"
                                description="Quando o Mercado Livre oferecer promoções para este anúncio, elas aparecem aqui com a análise de margem."
                            />
                        </div>
                    ) : null}

                    {classification.status === "product_cost_missing" || classification.status === "pricing_parameters_missing" ? (
                        <div className="space-y-4">
                            <div className="rounded-xl border border-warning/30 bg-warning-soft p-5">
                                <p className="flex items-center gap-2 text-sm font-semibold text-warning">
                                    <TriangleAlert aria-hidden className="size-4" />
                                    {classification.status === "product_cost_missing"
                                        ? "Custo ou frete do anúncio não informado"
                                        : "Ficha do anúncio incompleta"}
                                </p>
                                <p className="mt-1 text-sm text-ink">
                                    {classification.status === "product_cost_missing"
                                        ? "Sem o custo, não dá para calcular a margem — a automação manda este anúncio para revisão em vez de arriscar."
                                        : "Informe o imposto e a margem mínima e alvo deste anúncio para a automação poder decidir."}
                                </p>
                                <Link
                                    href={`/listing-sheets?mlb=${item.mlb}`}
                                    className={buttonVariants({ size: "sm", className: "mt-4" })}
                                >
                                    <IdCard aria-hidden />
                                    Completar ficha
                                </Link>
                            </div>
                            <div className="grid grid-cols-1 gap-3 xl:grid-cols-2">
                                {candidates.map((candidate) => (
                                    <UnclassifiedPromotionCard key={`${candidate.type}-${candidate.id}`} candidate={candidate} />
                                ))}
                            </div>
                        </div>
                    ) : null}

                    {classified && inputs ? (
                        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                            {classified.entries.map((entry) => (
                                <PromotionCard
                                    key={`${entry.candidate.type}-${entry.candidate.id}`}
                                    entry={entry}
                                    listPrice={item.price}
                                    currentMarginPct={pricing?.status === "computed" ? pricing.currentMarginPct : null}
                                    floorMarginPct={inputs.parameters.floorMarginPct}
                                />
                            ))}
                        </div>
                    ) : null}
                </section>
            </div>
        </>
    );
}
