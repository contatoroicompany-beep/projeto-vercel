import { AuthShell } from "@/components/auth-shell";
import type { Metadata } from "next";
import { InvalidResetLink } from "./invalid-reset-link";
import { ResetPasswordForm } from "./reset-password-form";

// The recovery token travels in this page's URL: keep it out of any Referer header.
export const metadata: Metadata = { referrer: "no-referrer" };

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

export default async function ResetPasswordPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const params = await searchParams;
    const tokenHash = firstValue(params.token_hash);

    return (
        <AuthShell>
            {tokenHash ? <ResetPasswordForm tokenHash={tokenHash} /> : <InvalidResetLink />}
        </AuthShell>
    );
}
