"use client";

import { useState, useTransition } from "react";
import { OctagonX, ShieldCheck } from "lucide-react";
import type { AccountControls } from "@/lib/api-client";
import { resumeAction, setAutoAction, stopAllAction, type ControlOutcome } from "@/app/(app)/controls/actions";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";

/** Chave do automático e parada geral. O automático nasce desligado; ligar é ato consciente. */
export function WriteControls({ controls }: { controls: AccountControls }) {
    const [isPending, startTransition] = useTransition();
    const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

    const run = (action: () => Promise<ControlOutcome>, done: string) =>
        startTransition(async () => {
            const outcome = await action();
            setMessage(
                outcome === "ok"
                    ? { ok: true, text: done }
                    : { ok: false, text: "Não deu certo. Nada foi alterado: confira o estado acima e tente de novo." },
            );
        });

    const toggleAuto = (checked: boolean) => {
        if (checked) {
            const sure = window.confirm(
                `Ligar a entrada automática? Promoções que passarem nas regras de margem entrarão sozinhas, até ${controls.dailyLimit} por dia. Relâmpago e oferta do dia continuam pedindo a sua aprovação.`,
            );
            if (!sure) return;
        }
        run(() => setAutoAction(checked), checked ? "Entrada automática ligada." : "Entrada automática desligada.");
    };

    return (
        <section aria-label="Controle de entradas automáticas" className="rounded-xl border border-line bg-surface p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                    <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
                        <ShieldCheck className="size-4" aria-hidden /> Entrada automática em promoções
                    </h2>
                    <p className="mt-1 text-sm text-ink-2">
                        {controls.stopAll
                            ? "PARADA GERAL ligada: nada entra sozinho, e saídas em lote e mudanças de título estão bloqueadas."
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
                            onCheckedChange={toggleAuto}
                            aria-label="Ligar entrada automática"
                        />
                        {controls.autoEnabled ? "Ligado" : "Desligado"}
                    </label>
                    {controls.stopAll ? (
                        <Button variant="secondary" disabled={isPending} onClick={() => run(resumeAction, "Retomado. O automático continua desligado até você ligar.")}>
                            Retomar
                        </Button>
                    ) : (
                        <Button variant="destructive" disabled={isPending} onClick={() => run(stopAllAction, "Parada geral ligada.")}>
                            <OctagonX className="size-4" aria-hidden /> Parada geral
                        </Button>
                    )}
                </div>
            </div>
            {message ? (
                <p role="status" className={`mt-3 text-sm ${message.ok ? "text-ink-2" : "text-danger"}`}>
                    {message.text}
                </p>
            ) : null}
        </section>
    );
}
