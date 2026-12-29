import { Button as ButtonPrimitive } from "@base-ui/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "cn";

const buttonVariants = cva(
    "inline-flex shrink-0 items-center justify-center gap-2 rounded-lg border text-sm font-medium whitespace-nowrap transition-[background-color,border-color,color,box-shadow] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-brand-blue/30 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
    {
        variants: {
            variant: {
                /** Main action: blue. */
                default:
                    "border-transparent bg-brand-blue text-white shadow-card hover:bg-brand-blue-hover active:bg-brand-blue-hover",
                outline:
                    "border-line-strong bg-surface text-ink hover:border-ink-3/60 hover:bg-surface-muted aria-expanded:bg-surface-muted",
                secondary: "border-transparent bg-brand-blue-soft text-brand-blue hover:bg-brand-blue-soft/70",
                ghost: "border-transparent bg-transparent text-ink-2 hover:bg-surface-muted hover:text-ink aria-expanded:bg-surface-muted",
                destructive: "border-transparent bg-danger text-white hover:bg-danger/90",
                "destructive-soft": "border-transparent bg-danger-soft text-danger hover:bg-danger-soft/70",
                link: "h-auto border-transparent px-0 text-brand-blue underline-offset-4 hover:underline",
            },
            size: {
                default: "h-9 px-3.5",
                sm: "h-8 px-3 text-[0.8125rem]",
                lg: "h-11 px-5 text-[0.9375rem]",
                icon: "size-9",
                "icon-sm": "size-8",
            },
        },
        defaultVariants: {
            variant: "default",
            size: "default",
        },
    },
);

function Button({
    className,
    variant = "default",
    size = "default",
    ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
    return <ButtonPrimitive data-slot="button" className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button, buttonVariants };
