import { Skeleton } from "@/components/ui/skeleton";

/** Generic loading layout: header, optional metric row, then a table-like card. */
export function PageSkeleton({ metrics = false, rows = 6 }: { metrics?: boolean; rows?: number }) {
    return (
        <div aria-busy="true" aria-label="Carregando">
            <Skeleton className="h-7 w-48" />
            <Skeleton className="mt-2 h-4 w-80 max-w-full" />
            {metrics ? (
                <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    {Array.from({ length: 4 }, (_, index) => (
                        <div key={index} className="rounded-xl border border-line bg-surface p-5 shadow-card">
                            <Skeleton className="h-3 w-28" />
                            <Skeleton className="mt-4 h-7 w-16" />
                            <Skeleton className="mt-3 h-3 w-32" />
                        </div>
                    ))}
                </div>
            ) : null}
            <div className="mt-6 rounded-xl border border-line bg-surface shadow-card">
                <div className="border-b border-line px-5 py-4">
                    <Skeleton className="h-4 w-40" />
                </div>
                <div className="divide-y divide-line">
                    {Array.from({ length: rows }, (_, index) => (
                        <div key={index} className="flex items-center gap-4 px-5 py-4">
                            <Skeleton className="size-10 rounded-lg" />
                            <div className="flex-1 space-y-2">
                                <Skeleton className="h-3.5 w-2/3" />
                                <Skeleton className="h-3 w-1/3" />
                            </div>
                            <Skeleton className="h-6 w-24 rounded-full" />
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
