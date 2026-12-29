"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function ListingSheetsError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar as fichas dos anúncios" retry={retry} />;
}
