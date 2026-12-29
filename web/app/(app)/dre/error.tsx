"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function FinanceError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar o financeiro" retry={retry} />;
}
