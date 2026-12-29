"use client";

import type { ReactNode } from "react";
import { Menu } from "@base-ui/react/menu";
import { cn } from "cn";

export function DropdownMenu({
    trigger,
    children,
    align = "end",
}: {
    trigger: React.ReactElement;
    children: ReactNode;
    align?: "start" | "end";
}) {
    return (
        <Menu.Root>
            <Menu.Trigger render={trigger} />
            <Menu.Portal>
                <Menu.Positioner sideOffset={6} align={align} className="z-50">
                    <Menu.Popup className="min-w-44 rounded-xl border border-line bg-surface p-1 shadow-raised transition-[opacity,transform] duration-100 outline-none data-[ending-style]:scale-95 data-[ending-style]:opacity-0 data-[starting-style]:scale-95 data-[starting-style]:opacity-0">
                        {children}
                    </Menu.Popup>
                </Menu.Positioner>
            </Menu.Portal>
        </Menu.Root>
    );
}

export function DropdownMenuItem({
    onClick,
    children,
    tone = "default",
    disabled,
}: {
    onClick?: () => void;
    children: ReactNode;
    tone?: "default" | "danger";
    disabled?: boolean;
}) {
    return (
        <Menu.Item
            onClick={onClick}
            disabled={disabled}
            className={cn(
                "flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-2 text-sm outline-none select-none data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 data-[highlighted]:bg-surface-muted [&_svg]:size-4 [&_svg]:shrink-0",
                tone === "danger" ? "text-danger" : "text-ink",
            )}
        >
            {children}
        </Menu.Item>
    );
}

export function DropdownMenuSeparator() {
    return <Menu.Separator className="my-1 h-px bg-line" />;
}
