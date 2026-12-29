import type { Metadata } from "next";
import { Download, Globe, Sparkles, Trash2 } from "lucide-react";
import { getAiUsage, listExtensionTokens } from "@/lib/api-client";
import { formatDateTime, formatRelative } from "@/lib/format";
import { requireApiConfig, settle, withSession } from "@/lib/server/api";
import { ConnectBrowser } from "@/components/extension/connect-browser";
import { buttonVariants } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/page-header";
import { revokeBrowserAction } from "./actions";

export const metadata: Metadata = { title: "Extensão" };
export const dynamic = "force-dynamic";

const STEPS = [
    "Baixe o arquivo da extensão e descompacte a pasta.",
    "No navegador, abra chrome://extensions (no Opera: opera://extensions) e ligue o “Modo do desenvolvedor”.",
    "Clique em “Carregar sem compactação” e escolha a pasta descompactada.",
    "Clique no ícone da extensão → “Conectar”: esta página abre e conecta sozinha.",
];

export default async function ExtensionPage({ searchParams }: { searchParams: Promise<{ ext?: string }> }) {
    const { ext } = await searchParams;
    const extensionId = ext && /^[a-p]{32}$/.test(ext) ? ext : null;
    const config = await requireApiConfig();
    const [tokens, usage] = await Promise.all([withSession((c) => listExtensionTokens(c)), settle(getAiUsage(config))]);

    return (
        <>
            <PageHeader
                title="Extensão para o navegador"
                description="Veja margem, preço mínimo seguro e vendas direto na página do anúncio no Mercado Livre — e melhore título, descrição e ficha técnica com IA, aplicando só o que você aprovar."
            />
            <div className="space-y-6">
                <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                    <h2 className="text-[0.9375rem] font-semibold text-ink">{extensionId ? "Conectar a extensão a este navegador" : "Conectar um navegador"}</h2>
                    <p className="mb-4 text-sm text-ink-2">
                        A extensão recebe um acesso próprio, que só vale para ela e pode ser revogado abaixo a qualquer momento. Sua senha nunca passa por ela.
                    </p>
                    <ConnectBrowser extensionId={extensionId} />
                </section>

                <section className="rounded-xl border border-line bg-surface shadow-card">
                    <div className="border-b border-line px-5 py-4">
                        <h2 className="text-[0.9375rem] font-semibold text-ink">Navegadores conectados</h2>
                    </div>
                    {tokens.length === 0 ? (
                        <p className="px-5 py-4 text-sm text-ink-2">Nenhum ainda.</p>
                    ) : (
                        <ul className="divide-y divide-line">
                            {tokens.map((token) => (
                                <li key={token.id} className="flex items-center justify-between gap-3 px-5 py-3">
                                    <div>
                                        <p className="text-sm font-medium text-ink">{token.label ?? "Navegador"}</p>
                                        <p className="text-xs text-ink-2">
                                            Conectado em {formatDateTime(token.createdAt)} · {token.lastUsedAt ? `usado ${formatRelative(token.lastUsedAt)}` : "ainda não usado"}
                                        </p>
                                    </div>
                                    <form action={revokeBrowserAction}>
                                        <input type="hidden" name="id" value={token.id} />
                                        <button type="submit" className={buttonVariants({ variant: "destructive-soft", size: "sm" })}>
                                            <Trash2 aria-hidden /> Revogar
                                        </button>
                                    </form>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>

                <div className="grid gap-6 lg:grid-cols-2">
                    <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                        <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-ink">
                            <Globe aria-hidden className="size-4" /> Instalar (Chrome, Opera, Edge)
                        </h2>
                        <ol className="mt-3 list-decimal space-y-1.5 pl-5 text-sm text-ink-2">
                            {STEPS.map((step) => (
                                <li key={step}>{step}</li>
                            ))}
                        </ol>
                        <a href="/extensao/promos-ml-extensao.zip" download className={buttonVariants({ className: "mt-4" })}>
                            <Download aria-hidden /> Baixar extensão (.zip)
                        </a>
                    </section>
                    <section className="rounded-xl border border-line bg-surface p-5 shadow-card">
                        <h2 className="flex items-center gap-2 text-[0.9375rem] font-semibold text-ink">
                            <Sparkles aria-hidden className="size-4" /> IA neste mês
                        </h2>
                        {usage ? (
                            usage.configured ? (
                                <>
                                    <p className="tabular mt-3 text-2xl font-semibold text-ink">
                                        {usage.calls} <span className="text-base font-normal text-ink-2">de {usage.limit} sugestões</span>
                                    </p>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-muted">
                                        <div className="h-full rounded-full bg-brand-blue" style={{ width: `${Math.min(100, (usage.calls / usage.limit) * 100)}%` }} />
                                    </div>
                                    <p className="mt-2 text-xs text-ink-2">O limite protege o custo da IA e renova todo dia 1º.</p>
                                </>
                            ) : (
                                <p className="mt-3 text-sm text-warning">A chave da IA ainda não foi configurada no servidor.</p>
                            )
                        ) : (
                            <p className="mt-3 text-sm text-ink-2">Uso indisponível agora.</p>
                        )}
                    </section>
                </div>
            </div>
        </>
    );
}
