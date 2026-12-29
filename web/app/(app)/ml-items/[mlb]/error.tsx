"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function MlItemError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar o anúncio" retry={retry} />;
}
