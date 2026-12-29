"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function MaqueteError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível montar a maquete" retry={retry} />;
}
