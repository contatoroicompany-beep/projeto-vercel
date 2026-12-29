import { AuthShell } from "@/components/auth-shell";
import { resolveLoginBanner } from "@/lib/auth/login-banner";
import { LoginForm } from "./login-form";

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const banner = resolveLoginBanner(firstValue(params.reason));

    return (
        <AuthShell>
            <LoginForm banner={banner} />
        </AuthShell>
    );
}
