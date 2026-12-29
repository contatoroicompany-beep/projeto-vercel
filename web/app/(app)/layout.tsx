import type { ReactNode } from "react";
import { getActionLog, getMlAccountStatus, getSweepRuns } from "@/lib/api-client";
import { formatRelative } from "@/lib/format";
import { getSessionEmail, requireApiConfig, settle } from "@/lib/server/api";
import { Brand } from "@/components/shell/brand";
import { SidebarNav } from "@/components/shell/sidebar-nav";
import { Topbar } from "@/components/shell/topbar";
import { ToastProvider } from "@/components/ui/toast";
import { TooltipProvider } from "@/components/ui/tooltip";

export default async function AppLayout({ children }: { children: ReactNode }) {
    const config = await requireApiConfig();
    // The shell must render even if one of these fails, so each resolves to null on error.
    const [account, runs, log, email] = await Promise.all([
        settle(getMlAccountStatus(config)),
        settle(getSweepRuns(config, 1)),
        settle(getActionLog(config, 100)),
        getSessionEmail(),
    ]);

    const reviewMlbs = new Set((log ?? []).filter((entry) => entry.action === "pending_review").map((entry) => entry.mlb));
    const lastRun = runs?.[0];

    return (
        <TooltipProvider>
            <ToastProvider>
                <div className="min-h-dvh">
                    <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col gap-7 border-r border-line bg-surface px-5 py-5 lg:flex">
                        <Brand />
                        <SidebarNav />
                    </aside>
                    <div className="lg:pl-64">
                        <Topbar
                            connection={account === null ? "unknown" : account.connected ? "connected" : "disconnected"}
                            lastSweepLabel={lastRun ? formatRelative(lastRun.startedAt) : null}
                            reviewCount={reviewMlbs.size}
                            email={email}
                        />
                        <main className="mx-auto w-full max-w-[1200px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
                    </div>
                </div>
            </ToastProvider>
        </TooltipProvider>
    );
}
