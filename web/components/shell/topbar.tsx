"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronDown, LogOut, Menu, Settings } from "lucide-react";
import { signOut } from "@/app/actions";
import { Drawer } from "@/components/ui/drawer";
import { DropdownMenu, DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Hint } from "@/components/ui/tooltip";
import { Brand } from "./brand";
import { SidebarNav } from "./sidebar-nav";
import { titleFor } from "./nav-items";

export interface TopbarProps {
    connection: "connected" | "disconnected" | "unknown";
    lastSweepLabel: string | null;
    reviewCount: number;
    email: string | null;
}

function ConnectionStatus({ connection, lastSweepLabel }: Pick<TopbarProps, "connection" | "lastSweepLabel">) {
    return (
        <div className="hidden items-center gap-4 text-xs md:flex">
            <Link
                href="/ml-account"
                className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 font-medium text-ink hover:bg-surface-muted"
            >
                <span
                    aria-hidden
                    className={
                        connection === "connected"
                            ? "size-2 rounded-full bg-success ring-3 ring-success/15"
                            : "size-2 rounded-full bg-warning ring-3 ring-warning/15"
                    }
                />
                {connection === "connected"
                    ? "Mercado Livre conectado"
                    : connection === "disconnected"
                      ? "Mercado Livre desconectado"
                      : "Status indisponível"}
            </Link>
            {lastSweepLabel ? (
                <span className="hidden text-ink-2 lg:inline">
                    Última varredura: <span className="font-medium text-ink">{lastSweepLabel}</span>
                </span>
            ) : null}
        </div>
    );
}

export function Topbar({ connection, lastSweepLabel, reviewCount, email }: TopbarProps) {
    const pathname = usePathname();
    const [menuOpen, setMenuOpen] = useState(false);
    const initial = (email?.[0] ?? "?").toUpperCase();

    return (
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-surface/90 px-4 backdrop-blur-sm sm:px-6">
            <button
                type="button"
                aria-label="Abrir menu"
                onClick={() => setMenuOpen(true)}
                className="-ml-1 rounded-lg p-2 text-ink-2 hover:bg-surface-muted lg:hidden"
            >
                <Menu aria-hidden className="size-5" />
            </button>
            <Drawer open={menuOpen} onOpenChange={setMenuOpen} title="Menu" side="left">
                <div className="flex h-full flex-col gap-6">
                    <Brand />
                    <SidebarNav onNavigate={() => setMenuOpen(false)} />
                </div>
            </Drawer>

            <p className="min-w-0 flex-1 truncate text-[0.9375rem] font-semibold text-ink">{titleFor(pathname)}</p>

            <ConnectionStatus connection={connection} lastSweepLabel={lastSweepLabel} />

            <Hint content={reviewCount > 0 ? `${reviewCount} anúncio(s) aguardando revisão` : "Nenhuma revisão pendente"}>
                <Link
                    href="/history?status=review"
                    aria-label={`Notificações: ${reviewCount} revisões pendentes`}
                    className="relative rounded-lg p-2 text-ink-2 hover:bg-surface-muted hover:text-ink"
                >
                    <Bell aria-hidden className="size-5" />
                    {reviewCount > 0 ? (
                        <span className="tabular absolute top-1 right-1 flex min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[0.625rem] leading-4 font-semibold text-white">
                            {reviewCount > 9 ? "9+" : reviewCount}
                        </span>
                    ) : null}
                </Link>
            </Hint>

            <DropdownMenu
                trigger={
                    <button
                        type="button"
                        className="flex items-center gap-2 rounded-lg p-1 pr-2 outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-brand-blue/40"
                    >
                        <span className="flex size-8 items-center justify-center rounded-full bg-brand-blue-soft text-sm font-semibold text-brand-blue">
                            {initial}
                        </span>
                        <ChevronDown aria-hidden className="hidden size-4 text-ink-3 sm:block" />
                    </button>
                }
            >
                <div className="px-2.5 py-2">
                    <p className="text-xs text-ink-3">Conectado como</p>
                    <p className="truncate text-sm font-medium text-ink">{email ?? "—"}</p>
                </div>
                <DropdownMenuSeparator />
                <Link href="/ml-account" className="flex items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-ink hover:bg-surface-muted">
                    <Settings aria-hidden className="size-4" />
                    Configurações
                </Link>
                <DropdownMenuItem onClick={() => void signOut()}>
                    <LogOut aria-hidden />
                    Sair
                </DropdownMenuItem>
            </DropdownMenu>
        </header>
    );
}
