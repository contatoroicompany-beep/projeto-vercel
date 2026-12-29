import { ImageOff } from "lucide-react";
import { cn } from "cn";

/** Product photo from ML's CDN (plain <img>: remote host, tiny size, no optimization needed). */
export function ListingThumb({ src, alt, size = "md" }: { src: string | null; alt: string; size?: "sm" | "md" | "lg" }) {
    const box = size === "sm" ? "size-9" : size === "lg" ? "size-20" : "size-11";
    if (!src) {
        return (
            <span className={cn("flex shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-3 ring-1 ring-line", box)}>
                <ImageOff aria-hidden className="size-4" />
            </span>
        );
    }
    return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
            src={src}
            alt={alt}
            loading="lazy"
            className={cn("shrink-0 rounded-lg bg-white object-contain ring-1 ring-line", box)}
        />
    );
}
