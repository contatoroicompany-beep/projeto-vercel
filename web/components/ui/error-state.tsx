"use client";

import { RefreshCw, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Body of every route's error.tsx: says what failed, offers a retry, never shows raw errors. */
export function ErrorState({ title, retry }: { title: string; retry: () => void }) {
    return (
        <div className="rounded-xl border border-line bg-surface px-6 py-14 text-center shadow-card">
            <div className="mx-auto mb-4 flex size-11 items-center justify-center rounded-xl bg-danger-soft text-danger">
                <TriangleAlert aria-hidden className="size-5" />
            </div>
            <h1 className="text-base font-semibold text-ink">{title}</h1>
            <p className="mx-auto mt-1 max-w-md text-sm text-ink-2">
                Ocorreu um erro ao buscar os dados. Verifique se a API está em execução e tente novamente.
            </p>
            <Button variant="outline" className="mt-5" onClick={() => retry()}>
                <RefreshCw aria-hidden />
                Tentar novamente
            </Button>
        </div>
    );
}
