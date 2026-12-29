import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Calculator, Gift, History, IdCard, Layers, ShieldCheck, Tag, Zap } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Ajuda" };

const FLOW = [
    { icon: Tag, title: "Anúncio", text: "Seus anúncios ativos, lidos direto do Mercado Livre.", href: "/ml-items" },
    { icon: Calculator, title: "Custos", text: "Custo de cada SKU, no cadastro de Produtos.", href: "/products" },
    { icon: IdCard, title: "Ficha do anúncio", text: "Composição, imposto e margem próprios de cada MLB.", href: "/listing-sheets" },
    { icon: Gift, title: "Promoção disponível", text: "As campanhas que o Mercado Livre oferece a cada anúncio.", href: "/ml-items" },
    { icon: ShieldCheck, title: "Cálculo", text: "O preço mínimo que ainda respeita sua margem mínima.", href: "/ml-items" },
    { icon: Zap, title: "Decisão", text: "Aderir, trocar, ignorar ou pedir sua revisão.", href: "/sweeps" },
    { icon: History, title: "Histórico", text: "Cada decisão registrada, com o motivo e os números.", href: "/history" },
];

const FAQ = [
    {
        q: "A automação pode me fazer vender com prejuízo?",
        a: "Não por decisão própria. Para cada anúncio ela calcula o preço mínimo que mantém a margem mínima configurada e só adere a promoções cujo preço fica acima dele. Se faltar custo, imposto ou margem na ficha, o anúncio vai para revisão em vez de arriscar.",
    },
    {
        q: "O que acontece com anúncios sem custo cadastrado?",
        a: "Eles aparecem como “Custo não informado” e, na varredura, vão para “Revisão necessária”. Nada é feito neles até você cadastrar o custo. O preço de vendas passadas não é usado como limite, porque a loja pode ter vendido com margem baixa ou prejuízo.",
    },
    {
        q: "De onde vêm as sugestões de frete, categoria e comissão?",
        a: "Das suas vendas no Mercado Livre: a plataforma importa os pedidos dos últimos 120 dias (botão “Sincronizar vendas” em Vendas, e automaticamente uma vez por dia), incluindo o frete real de cada venda. Comissão e frete de cada anúncio vêm dessas vendas; custo, imposto e margem vêm da ficha que você preenche.",
    },
    {
        q: "Qual regra vale para um anúncio?",
        a: "A ficha do próprio anúncio (Fichas). Não existe regra global nem por categoria: cada MLB tem sua composição, seu imposto e suas margens. Para preencher muitos de uma vez, use a seleção em massa, o imposto por tipo (Clássico/Premium) ou a importação por planilha.",
    },
    {
        q: "Pausar um cenário tira os anúncios das promoções?",
        a: "Não. Pausar só impede que o cenário entre nas próximas varreduras; as promoções em que os anúncios já estão continuam como estão.",
    },
    {
        q: "A simulação na página do anúncio altera algo no Mercado Livre?",
        a: "Não. A simulação é somente leitura: mostra o que a automação decidiria, sem enviar nada.",
    },
];

export default function HelpPage() {
    return (
        <>
            <PageHeader title="Ajuda" description="Como a plataforma decide — e por que você pode confiar em cada decisão." />

            <section className="rounded-xl border border-line bg-surface p-5 shadow-card sm:p-6">
                <h2 className="text-[0.9375rem] font-semibold text-ink">O caminho de cada decisão</h2>
                <ol className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
                    {FLOW.map((step, index) => (
                        <li key={step.title}>
                            <Link
                                href={step.href}
                                className="group flex h-full flex-col rounded-lg border border-line p-3.5 transition-shadow hover:shadow-raised"
                            >
                                <span className="flex items-center justify-between">
                                    <span className="flex size-8 items-center justify-center rounded-lg bg-brand-yellow-soft text-brand-yellow-ink">
                                        <step.icon aria-hidden className="size-4" />
                                    </span>
                                    <span className="tabular text-xs font-semibold text-ink-3">{index + 1}</span>
                                </span>
                                <span className="mt-3 text-sm font-semibold text-ink">{step.title}</span>
                                <span className="mt-0.5 text-xs text-ink-2">{step.text}</span>
                            </Link>
                        </li>
                    ))}
                </ol>
            </section>

            <section className="mt-6 rounded-xl border border-line bg-surface shadow-card">
                <h2 className="border-b border-line px-5 py-4 text-[0.9375rem] font-semibold text-ink">Perguntas frequentes</h2>
                <div className="divide-y divide-line">
                    {FAQ.map((item) => (
                        <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
                            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium text-ink">
                                {item.q}
                                <ArrowRight aria-hidden className="size-4 shrink-0 text-ink-3 transition-transform group-open:rotate-90" />
                            </summary>
                            <p className="mt-2 text-sm text-ink-2">{item.a}</p>
                        </details>
                    ))}
                </div>
            </section>

            <p className="mt-6 flex items-center gap-2 text-sm text-ink-2">
                <Layers aria-hidden className="size-4 text-ink-3" />
                Pronto para começar?{" "}
                <Link href="/scenarios/new" className="font-medium text-brand-blue hover:underline">
                    Crie seu primeiro cenário
                </Link>
            </p>
        </>
    );
}
