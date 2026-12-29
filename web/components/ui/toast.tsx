"use client";

import { createContext, Suspense, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";
import { cn } from "cn";

type ToastTone = "success" | "info" | "warning";

interface ToastItem {
    id: number;
    tone: ToastTone;
    message: string;
}

const ToastContext = createContext<(message: string, tone?: ToastTone) => void>(() => {});

export function useToast() {
    return useContext(ToastContext);
}

/**
 * Server actions can't show a toast directly, so they redirect with `?toast=<key>`; this maps
 * the key to a message. Only known keys render — the param never injects arbitrary text.
 */
export const FLASH_MESSAGES: Record<string, { message: string; tone: ToastTone }> = {
    scenario_created: { message: "Cenário criado com sucesso.", tone: "success" },
    scenario_updated: { message: "Cenário atualizado.", tone: "success" },
    scenario_paused: { message: "Cenário pausado. Ele não entra nas próximas varreduras.", tone: "info" },
    scenario_resumed: { message: "Cenário reativado.", tone: "success" },
    scenario_deleted: { message: "Cenário excluído. O histórico foi mantido.", tone: "info" },
    product_saved: { message: "Produto salvo. O custo já vale para os anúncios desse SKU.", tone: "success" },
    product_deleted: { message: "Produto removido do catálogo.", tone: "info" },
    stock_saved: { message: "Movimentação de estoque registrada.", tone: "success" },
    expense_saved: { message: "Despesa salva.", tone: "success" },
    expense_deleted: { message: "Despesa removida.", tone: "info" },
    sweep_started: { message: "Varredura iniciada.", tone: "success" },
    sweep_nothing: { message: "Nenhum anúncio para varrer: ative um cenário com anúncios.", tone: "warning" },
    sweep_no_account: { message: "Conecte sua conta do Mercado Livre antes de rodar a varredura.", tone: "warning" },
};

const TONE_STYLES: Record<ToastTone, { icon: typeof Info; className: string }> = {
    success: { icon: CheckCircle2, className: "text-success" },
    info: { icon: Info, className: "text-brand-blue" },
    warning: { icon: AlertTriangle, className: "text-warning" },
};

function FlashReader({ push }: { push: (message: string, tone?: ToastTone) => void }) {
    const params = useSearchParams();
    const router = useRouter();
    const pathname = usePathname();
    const key = params.get("toast");

    useEffect(() => {
        if (!key) return;
        const flash = FLASH_MESSAGES[key];
        if (flash) push(flash.message, flash.tone);
        const next = new URLSearchParams(params.toString());
        next.delete("toast");
        const query = next.toString();
        router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    }, [key, params, pathname, push, router]);

    return null;
}

export function ToastProvider({ children }: { children: ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const nextId = useRef(1);

    const dismiss = useCallback((id: number) => {
        setToasts((current) => current.filter((toast) => toast.id !== id));
    }, []);

    const push = useCallback(
        (message: string, tone: ToastTone = "success") => {
            const id = nextId.current++;
            setToasts((current) => [...current.slice(-2), { id, tone, message }]);
            window.setTimeout(() => dismiss(id), 4500);
        },
        [dismiss],
    );

    return (
        <ToastContext.Provider value={push}>
            {children}
            <Suspense fallback={null}>
                <FlashReader push={push} />
            </Suspense>
            <div
                aria-live="polite"
                className="pointer-events-none fixed right-4 bottom-4 z-[70] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
            >
                {toasts.map((toast) => {
                    const { icon: Icon, className } = TONE_STYLES[toast.tone];
                    return (
                        <div
                            key={toast.id}
                            role="status"
                            className="pointer-events-auto flex animate-in items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 text-sm text-ink shadow-raised duration-200 fade-in slide-in-from-bottom-2"
                        >
                            <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", className)} />
                            <p className="flex-1">{toast.message}</p>
                            <button
                                type="button"
                                aria-label="Fechar aviso"
                                onClick={() => dismiss(toast.id)}
                                className="-mr-1 rounded p-0.5 text-ink-3 hover:text-ink"
                            >
                                <X aria-hidden className="size-4" />
                            </button>
                        </div>
                    );
                })}
            </div>
        </ToastContext.Provider>
    );
}
