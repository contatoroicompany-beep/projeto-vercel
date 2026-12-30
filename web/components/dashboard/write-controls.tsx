"use client";

import { useTransition } from "react";
import { OctagonX, ShieldCheck } from "lucide-react";
import type { AccountControls } from "@/lib/api-client";
import { resumeAction, setAutoAction, stopAllAction } from "@/app/(app)/controls/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

/** Chave do automático e parada geral. O automático nasce desligado; ligar é ato consciente. */
export function WriteControls({ controls }: { controls: AccountControls }) {
    const [isPending, startTransition] = useTransition();
    const run = (action: () => Promise<unknown>) => startTransition(() => void action());

    return (
        <section aria-label="Controle de entradas automáticas" className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <ShieldCheck className="size-4" aria-hidden /> Entrada automática em promoções
                    </h2>
                    <p className="mt-1 text-sm text-ink-2">
                        {controls.stopAll
                            ? "PARADA GERAL ligada: nada entra sozinho e a fila está segurada."
                            : controls.autoEnabled
                              ? `Ligada. Hoje: ${controls.autoToday} de ${controls.dailyLimit} entradas permitidas.`
                              : "Desligada. As sugestões ficam aguardando a sua aprovação."}
                    </p>
                </div>
                <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm text-ink">
                        <Switch
                            checked={controls.autoEnabled}
                            disabled={isPending || controls.stopAll}
                            onCheckedChange={(checked) => run(() => setAutoAction(checked))}
                            aria-label="Ligar entrada automática"
                        />
                        {controls.autoEnabled ? "Ligado" : "Desligado"}
                    </label>
                    {controls.stopAll ? (
                        <Button variant="secondary" disabled={isPending} onClick={() => run(resumeAction)}>
                            Retomar
                        </Button>
                    ) : (
                        <Button variant="destructive" disabled={isPending} onClick={() => run(stopAllAction)}>
                            <OctagonX className="size-4" aria-hidden /> Parada geral
                        </Button>
                    )}
                </div>
            </div>
        </section>
    );
}
