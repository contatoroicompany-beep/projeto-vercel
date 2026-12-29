import type { ReactNode } from "react";
import { BadgePercent, History, ShieldCheck, Zap } from "lucide-react";

const POINTS = [
    { icon: Zap, title: "Automação", text: "Adere às promoções do Mercado Livre por você, em lote." },
    { icon: ShieldCheck, title: "Segurança de margem", text: "Nunca aceita um desconto abaixo da sua margem mínima." },
    { icon: History, title: "Controle", text: "Cada decisão registrada, com o motivo e os números." },
];

/** Frame for login, signup and password pages: brand story on the left, the form on the right. */
export function AuthShell({ children }: { children: ReactNode }) {
    return (
        <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <aside className="relative hidden flex-col justify-between overflow-hidden border-r border-line bg-surface p-10 lg:flex">
                <div className="flex items-center gap-2.5">
                    <span className="flex size-9 items-center justify-center rounded-[10px] bg-brand-yellow text-ink shadow-[inset_0_-2px_0_rgb(0_0_0/0.08)]">
                        <BadgePercent aria-hidden className="size-5" strokeWidth={2.25} />
                    </span>
                    <span className="text-[0.9375rem] font-semibold tracking-tight text-ink">Promos ML</span>
                </div>
                <div className="max-w-md">
                    <h2 className="text-[1.75rem] leading-tight font-semibold tracking-tight text-ink">
                        A central inteligente das suas promoções no Mercado Livre.
                    </h2>
                    <ul className="mt-8 space-y-5">
                        {POINTS.map((point) => (
                            <li key={point.title} className="flex gap-3">
                                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand-blue-soft text-brand-blue">
                                    <point.icon aria-hidden className="size-4" />
                                </span>
                                <span>
                                    <span className="block text-sm font-semibold text-ink">{point.title}</span>
                                    <span className="block text-sm text-ink-2">{point.text}</span>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
                <p className="text-xs text-ink-3">Ferramenta independente, integrada à API oficial do Mercado Livre.</p>
                <span aria-hidden className="absolute -right-24 -bottom-24 size-72 rounded-full bg-brand-yellow/20 blur-3xl" />
            </aside>
            <div className="flex items-center justify-center px-4 py-12 sm:px-8">
                <div className="w-full max-w-sm">
                    <div className="mb-8 flex items-center gap-2.5 lg:hidden">
                        <span className="flex size-9 items-center justify-center rounded-[10px] bg-brand-yellow text-ink">
                            <BadgePercent aria-hidden className="size-5" strokeWidth={2.25} />
                        </span>
                        <span className="text-[0.9375rem] font-semibold tracking-tight text-ink">Promos ML</span>
                    </div>
                    <div className="rounded-xl border border-line bg-surface p-6 shadow-card sm:p-8 [&>*]:max-w-none">{children}</div>
                </div>
            </div>
        </main>
    );
}
