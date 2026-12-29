"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function PickingError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível abrir a separação" retry={retry} />;
}
