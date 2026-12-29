"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function CapacityError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível calcular a capacidade" retry={retry} />;
}
