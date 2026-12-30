import {
    Box,
    Boxes,
    ClipboardCheck,
    FileBarChart,
    Gauge,
    History,
    IdCard,
    Layers,
    LayoutDashboard,
    LifeBuoy,
    Megaphone,
    Package,
    Puzzle,
    Radar,
    Receipt,
    Settings,
    ShoppingCart,
    Tag,
    type LucideIcon,
} from "lucide-react";

export interface NavItem {
    href: string;
    label: string;
    icon: LucideIcon;
}

export interface NavGroup {
    label: string | null;
    items: NavItem[];
}

/** Grouped by job: the day-to-day operation, the promotion automation, and the finances. */
export const NAV_GROUPS: NavGroup[] = [
    {
        label: null,
        items: [
            { href: "/dashboard", label: "Visão Geral", icon: LayoutDashboard },
            { href: "/maquete", label: "Maquete 3D", icon: Box },
        ],
    },
    {
        label: "Operação",
        items: [
            { href: "/sales", label: "Vendas", icon: ShoppingCart },
            { href: "/products", label: "Produtos", icon: Package },
            { href: "/stock", label: "Estoque", icon: Boxes },
            { href: "/picking", label: "Separação", icon: ClipboardCheck },
            { href: "/capacity", label: "Capacidade", icon: Gauge },
        ],
    },
    {
        label: "Promoções",
        items: [
            { href: "/ml-items", label: "Anúncios", icon: Tag },
            { href: "/listing-sheets", label: "Fichas", icon: IdCard },
            { href: "/scenarios", label: "Cenários", icon: Layers },
            { href: "/sweeps", label: "Varreduras", icon: Radar },
            { href: "/history", label: "Histórico", icon: History },
        ],
    },
    {
        label: "Publicidade",
        items: [{ href: "/ads", label: "Mercado Ads", icon: Megaphone }],
    },
    {
        label: "Financeiro",
        items: [
            { href: "/dre", label: "DRE", icon: FileBarChart },
            { href: "/expenses", label: "Despesas e extrato", icon: Receipt },
        ],
    },
];

export const SECONDARY_NAV: NavItem[] = [
    { href: "/extension", label: "Extensão", icon: Puzzle },
    { href: "/ml-account", label: "Configurações", icon: Settings },
    { href: "/help", label: "Ajuda", icon: LifeBuoy },
];

const ALL_ITEMS = [...NAV_GROUPS.flatMap((group) => group.items), ...SECONDARY_NAV];

export function isActive(pathname: string, href: string): boolean {
    return pathname === href || pathname.startsWith(`${href}/`);
}

export function titleFor(pathname: string): string {
    return ALL_ITEMS.find((item) => isActive(pathname, item.href))?.label ?? "Promos ML";
}
