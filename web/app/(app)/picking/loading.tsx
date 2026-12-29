import { Loader2 } from "lucide-react";

export default function Loading() {
    return (
        <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-surface py-20 text-center shadow-card" aria-busy="true">
            <Loader2 aria-hidden className="size-6 animate-spin text-brand-blue" />
            <p className="mt-3 text-sm font-medium text-ink">Montando a fila de separação…</p>
            <p className="text-xs text-ink-2">Conferindo no Mercado Livre quais envios estão prontos.</p>
        </div>
    );
}
