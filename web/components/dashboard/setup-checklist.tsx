import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { cn } from "cn";

export interface SetupStep {
    title: string;
    detail: string;
    href: string;
    done: boolean;
}

/** The product's logic as a checklist: account → rules → costs → scenario → sweep. */
export function SetupChecklist({ steps }: { steps: SetupStep[] }) {
    const done = steps.filter((step) => step.done).length;
    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <div className="border-b border-line px-5 py-4">
                <div className="flex items-center justify-between gap-3">
                    <h2 className="text-[0.9375rem] font-semibold text-ink">Configuração da automação</h2>
                    <span className="tabular text-xs font-medium text-ink-2">
                        {done} de {steps.length}
                    </span>
                </div>
                <div className="mt-3 flex gap-1" aria-hidden>
                    {steps.map((step) => (
                        <span key={step.title} className={cn("h-1 flex-1 rounded-full", step.done ? "bg-success" : "bg-line")} />
                    ))}
                </div>
            </div>
            <ol className="divide-y divide-line">
                {steps.map((step, index) => (
                    <li key={step.title}>
                        <Link href={step.href} className="group flex items-start gap-3 px-5 py-3.5 transition-colors hover:bg-surface-muted/70">
                            <span
                                className={cn(
                                    "tabular mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full text-[0.6875rem] font-semibold",
                                    step.done ? "bg-success text-white" : "bg-surface-muted text-ink-2 ring-1 ring-line-strong",
                                )}
                            >
                                {step.done ? <Check aria-hidden className="size-3" strokeWidth={3} /> : index + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className={cn("block text-sm font-medium", step.done ? "text-ink-2" : "text-ink")}>
                                    {step.title}
                                    <span className="sr-only">{step.done ? " (concluído)" : " (pendente)"}</span>
                                </span>
                                <span className="block text-xs text-ink-2">{step.detail}</span>
                            </span>
                            <ArrowRight aria-hidden className="mt-0.5 size-4 shrink-0 text-ink-3 opacity-0 transition-opacity group-hover:opacity-100" />
                        </Link>
                    </li>
                ))}
            </ol>
        </section>
    );
}
