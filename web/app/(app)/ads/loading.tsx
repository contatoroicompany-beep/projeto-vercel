export default function AdsLoading() {
    return (
        <div aria-busy="true" aria-live="polite" className="space-y-6">
            <p className="sr-only">Carregando a Publicidade…</p>
            <div className="h-8 w-48 animate-pulse rounded-lg bg-surface-muted" />
            <div className="h-9 w-full max-w-xl animate-pulse rounded-lg bg-surface-muted" />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                {Array.from({ length: 6 }, (_, index) => (
                    <div key={index} className="h-32 animate-pulse rounded-xl border border-line bg-surface" />
                ))}
            </div>
            <div className="h-72 animate-pulse rounded-xl border border-line bg-surface" />
        </div>
    );
}
