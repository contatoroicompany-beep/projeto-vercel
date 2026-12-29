"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";
import { isActive, NAV_GROUPS, SECONDARY_NAV, type NavItem } from "./nav-items";

function NavLink({ item, onNavigate }: { item: NavItem; onNavigate?: () => void }) {
    const pathname = usePathname();
    const active = isActive(pathname, item.href);
    const Icon = item.icon;
    return (
        <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
                "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-blue/40",
                active ? "bg-brand-blue-soft text-brand-blue" : "text-ink-2 hover:bg-surface-muted hover:text-ink",
            )}
        >
            {/* Yellow side marker: brand identity on the one element that says "you are here". */}
            <span
                aria-hidden
                className={cn(
                    "absolute top-1.5 bottom-1.5 -left-3 w-1 rounded-r-full bg-brand-yellow transition-opacity",
                    active ? "opacity-100" : "opacity-0",
                )}
            />
            <Icon aria-hidden className={cn("size-[1.125rem] shrink-0", active ? "text-brand-blue" : "text-ink-3 group-hover:text-ink-2")} />
            {item.label}
        </Link>
    );
}

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
    return (
        <nav aria-label="Navegação principal" className="flex min-h-0 flex-1 flex-col">
            <div className="-mx-1 min-h-0 flex-1 space-y-4 overflow-y-auto px-1">
                {NAV_GROUPS.map((group) => (
                    <div key={group.label ?? "home"} className="space-y-0.5">
                        {group.label ? (
                            <p className="px-3 pb-1 text-[0.6875rem] font-semibold tracking-wider text-ink-3 uppercase">{group.label}</p>
                        ) : null}
                        {group.items.map((item) => (
                            <NavLink key={item.href} item={item} onNavigate={onNavigate} />
                        ))}
                    </div>
                ))}
            </div>
            <div className="mt-3 space-y-0.5 border-t border-line pt-3">
                {SECONDARY_NAV.map((item) => (
                    <NavLink key={item.href} item={item} onNavigate={onNavigate} />
                ))}
            </div>
        </nav>
    );
}
