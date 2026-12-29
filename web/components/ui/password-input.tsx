"use client"

import * as React from "react"
import { Eye, EyeOff } from "lucide-react"
import { cn } from "cn"

import { Input } from "@/components/ui/input"

type PasswordInputProps = Omit<React.ComponentProps<typeof Input>, "type">

function PasswordInput({ className, ...props }: PasswordInputProps) {
    const [visible, setVisible] = React.useState(false)
    const Icon = visible ? EyeOff : Eye

    return (
        <div className="relative">
            <Input
                {...props}
                type={visible ? "text" : "password"}
                className={cn(className, "pr-9 [&::-ms-reveal]:hidden")}
            />
            <button
                type="button"
                aria-pressed={visible}
                aria-label={visible ? "Ocultar senha" : "Mostrar senha"}
                onClick={() => setVisible((current) => !current)}
                className="absolute inset-y-0 right-0 flex w-9 items-center justify-center rounded-r-lg text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
            >
                <Icon className="size-4" aria-hidden="true" />
            </button>
        </div>
    )
}

export { PasswordInput }
