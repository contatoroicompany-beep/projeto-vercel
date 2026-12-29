"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function MlItemsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar os anúncios" retry={retry} />;
}
