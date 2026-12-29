"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function SweepsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar as varreduras" retry={retry} />;
}
