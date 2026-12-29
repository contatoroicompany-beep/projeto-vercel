"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Copy, Loader2, PlugZap } from "lucide-react";
import { connectBrowserAction } from "@/app/(app)/extension/actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";

type ExtensionRuntime = { runtime?: { sendMessage?: (id: string, message: unknown, callback: (response: unknown) => void) => void; lastError?: unknown } };

/** Hands a fresh token straight to the extension (when it opened this page), or shows it to paste once. */
export function ConnectBrowser({ extensionId }: { extensionId: string | null }) {
    const router = useRouter();
    const toast = useToast();
    const [label, setLabel] = useState("");
    const [manualToken, setManualToken] = useState<string | null>(null);
    const [connected, setConnected] = useState(false);
    const [pending, startTransition] = useTransition();

    function connect() {
        startTransition(async () => {
            const browserName = navigator.userAgent.includes("OPR/") ? "Opera" : "Chrome";
            const result = await connectBrowserAction(label.trim() || browserName);
            if (!result.ok) return toast("Não foi possível gerar o acesso da extensão.", "warning");
            const chromeApi = (window as unknown as { chrome?: ExtensionRuntime }).chrome;
            const send = chromeApi?.runtime?.sendMessage;
            if (extensionId && send) {
                send(extensionId, { type: "connect", token: result.token, apiUrl: result.apiUrl }, (response) => {
                    if ((response as { ok?: boolean } | undefined)?.ok) {
                        setConnected(true);
                        toast("Extensão conectada. Já pode abrir um anúncio no Mercado Livre.", "success");
                        router.refresh();
                    } else {
                        // The extension didn't answer: fall back to pasting the token by hand.
                        setManualToken(result.token);
                    }
                });
            } else {
                setManualToken(result.token);
            }
            router.refresh();
        });
    }

    if (connected) {
        return (
            <p className="flex items-center gap-2 rounded-lg border border-success/20 bg-success-soft px-4 py-3 text-sm text-success">
                <CheckCircle2 aria-hidden className="size-4" /> Extensão conectada neste navegador.
            </p>
        );
    }

    if (manualToken) {
        return (
            <div className="space-y-2 rounded-lg border border-brand-blue/30 bg-brand-blue-soft/40 px-4 py-3 text-sm">
                <p className="font-medium text-ink">Copie o código abaixo e cole no ícone da extensão → “Colar código”.</p>
                <p className="text-xs text-ink-2">Ele aparece só agora. Se perder, gere outro e revogue este.</p>
                <div className="flex gap-2">
                    <Input readOnly value={manualToken} className="font-mono text-xs" onFocus={(event) => event.target.select()} />
                    <Button
                        variant="outline"
                        onClick={() => {
                            void navigator.clipboard.writeText(manualToken);
                            toast("Código copiado.", "success");
                        }}
                    >
                        <Copy aria-hidden /> Copiar
                    </Button>
                </div>
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="flex flex-1 flex-col gap-1 text-sm font-medium text-ink">
                Nome deste navegador (opcional)
                <Input value={label} onChange={(event) => setLabel(event.target.value)} placeholder="Ex.: Opera do escritório" maxLength={80} />
            </label>
            <Button onClick={connect} disabled={pending}>
                {pending ? <Loader2 aria-hidden className="animate-spin" /> : <PlugZap aria-hidden />}
                {extensionId ? "Conectar a extensão" : "Gerar código de acesso"}
            </Button>
        </div>
    );
}
