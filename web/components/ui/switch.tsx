"use client";

import { Switch as SwitchPrimitive } from "@base-ui/react/switch";
import { cn } from "cn";

export function Switch({ className, ...props }: SwitchPrimitive.Root.Props) {
    return (
        <SwitchPrimitive.Root
            className={cn(
                "relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full bg-line-strong p-0.5 transition-colors outline-none focus-visible:ring-3 focus-visible:ring-brand-blue/30 data-[checked]:bg-success data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50",
                className,
            )}
            {...props}
        >
            <SwitchPrimitive.Thumb className="size-4 rounded-full bg-white shadow-sm transition-transform duration-150 data-[checked]:translate-x-4" />
        </SwitchPrimitive.Root>
    );
}
