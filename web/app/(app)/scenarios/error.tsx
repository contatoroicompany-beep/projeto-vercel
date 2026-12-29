"use client";

import { ErrorState } from "@/components/ui/error-state";

export default function ScenariosError({ retry }: { error: Error & { digest?: string }; retry: () => void }) {
    return <ErrorState title="Não foi possível carregar os cenários" retry={retry} />;
}
