import type { ComponentProps, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import {
    AlertTriangle,
    CheckCircle2,
    Circle,
    CircleDot,
    Clock,
    Minus,
    PauseCircle,
    RefreshCw,
    XCircle,
    type LucideIcon,
} from "lucide-react";
import { cn } from "cn";

const badgeVariants = cva(
    "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap [&_svg]:size-3.5 [&_svg]:shrink-0",
    {
        variants: {
            tone: {
                neutral: "border-line bg-surface-muted text-ink-2",
                info: "border-transparent bg-info-soft text-brand-blue",
                success: "border-transparent bg-success-soft text-success",
                warning: "border-transparent bg-warning-soft text-warning",
                danger: "border-transparent bg-danger-soft text-danger",
                brand: "border-transparent bg-brand-yellow-soft text-brand-yellow-ink",
            },
        },
        defaultVariants: { tone: "neutral" },
    },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>["tone"]>;

export function Badge({
    tone,
    className,
    ...props
}: ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
    return <span data-slot="badge" className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/**
 * Every status the painel can show. Status is never color-only: each one carries an icon and
 * a text label, so it reads the same for color-blind users and in grayscale.
 */
export type StatusKind =
    | "active"
    | "paused"
    | "connected"
    | "disconnected"
    | "joined"
    | "upgraded"
    | "review"
    | "skipped"
    | "failed"
    | "configured"
    | "incomplete"
    | "safe"
    | "risk"
    | "attention"
    | "running"
    | "queued"
    | "completed";

const STATUS: Record<StatusKind, { tone: BadgeTone; icon: LucideIcon; label: string }> = {
    active: { tone: "success", icon: CircleDot, label: "Ativa" },
    paused: { tone: "neutral", icon: PauseCircle, label: "Pausado" },
    connected: { tone: "success", icon: CircleDot, label: "Conectado" },
    disconnected: { tone: "warning", icon: Circle, label: "Desconectado" },
    joined: { tone: "success", icon: CheckCircle2, label: "Aderiu" },
    upgraded: { tone: "info", icon: RefreshCw, label: "Trocou promoção" },
    review: { tone: "warning", icon: AlertTriangle, label: "Revisão necessária" },
    skipped: { tone: "neutral", icon: Minus, label: "Ignorado" },
    failed: { tone: "danger", icon: XCircle, label: "Falhou" },
    configured: { tone: "success", icon: CheckCircle2, label: "Configurado" },
    incomplete: { tone: "warning", icon: AlertTriangle, label: "Custo não informado" },
    safe: { tone: "success", icon: CheckCircle2, label: "Promoção segura" },
    risk: { tone: "danger", icon: XCircle, label: "Abaixo do piso" },
    attention: { tone: "warning", icon: AlertTriangle, label: "Atenção" },
    running: { tone: "info", icon: RefreshCw, label: "Em andamento" },
    queued: { tone: "info", icon: Clock, label: "Na fila" },
    completed: { tone: "success", icon: CheckCircle2, label: "Concluída" },
};

export function StatusBadge({
    status,
    label,
    className,
}: {
    status: StatusKind;
    /** Overrides the default label while keeping the status' icon and tone. */
    label?: ReactNode;
    className?: string;
}) {
    const { tone, icon: Icon, label: defaultLabel } = STATUS[status];
    return (
        <Badge tone={tone} className={className}>
            <Icon aria-hidden className={status === "running" ? "animate-spin [animation-duration:2s]" : undefined} />
            {label ?? defaultLabel}
        </Badge>
    );
}
