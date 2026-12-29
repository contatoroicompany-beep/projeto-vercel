import type { Metadata } from "next";
import Link from "next/link";
import { PlugZap, TriangleAlert } from "lucide-react";
import { ApiClientError, getPickingQueue, getProducts, type PickingQueueItem } from "@/lib/api-client";
import { requireApiConfig, settle } from "@/lib/server/api";
import { redirect } from "next/navigation";
import { PickingStation } from "@/components/picking/picking-station";
import { buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";

export const metadata: Metadata = { title: "Separação" };
// Building the queue checks every shipment at ML; give it room on serverless hosts.
export const maxDuration = 60;

export default async function PickingPage() {
    const config = await requireApiConfig();
    let queue: PickingQueueItem[] | "not_linked" | "upstream_error";
    try {
        queue = await getPickingQueue(config);
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) redirect("/login");
        queue = error instanceof ApiClientError && error.status === 409 ? "not_linked" : "upstream_error";
    }
    const products = (await settle(getProducts(config))) ?? [];

    return (
        <>
            <PageHeader
                title="Separação de pedidos"
                description="Bipe cada produto do pedido. Ao confirmar, o estoque baixa sozinho e a etiqueta oficial do Mercado Livre é aberta para impressão."
            />
            {queue === "not_linked" || queue === "upstream_error" ? (
                <div className="rounded-xl border border-line bg-surface shadow-card">
                    <EmptyState
                        icon={queue === "not_linked" ? PlugZap : TriangleAlert}
                        title={queue === "not_linked" ? "Conecte sua conta do Mercado Livre" : "Não foi possível montar a fila agora"}
                        description={
                            queue === "not_linked"
                                ? "A fila de separação vem dos seus pedidos no Mercado Livre."
                                : "O Mercado Livre não respondeu. Atualize a página em instantes."
                        }
                        action={
                            queue === "not_linked" ? (
                                <Link href="/ml-account" className={buttonVariants()}>
                                    Conectar conta
                                </Link>
                            ) : undefined
                        }
                    />
                </div>
            ) : (
                <PickingStation queue={queue} products={products} />
            )}
        </>
    );
}
