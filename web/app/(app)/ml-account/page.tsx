import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, KeyRound, Link2, PlugZap, ShieldCheck, TriangleAlert } from "lucide-react";
import { connectedAccounts, getMlAccountStatus, getMlCredentials } from "@/lib/api-client";
import type { MlAccountStatus, MlCredential } from "@/lib/api-client";
import { withSession } from "@/lib/server/api";
import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { StatusBadge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { Input } from "@/components/ui/input";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import {
    startMlConnection,
    createCredentialAction,
    deleteCredentialAction,
    updateCredentialAction,
    disconnectMlAccountAction,
} from "./actions";
import { resolveConnectionBanner, resolveCredentialNotice, resolveEditingCredential } from "./banner";

export const metadata: Metadata = { title: "Configurações" };

type SearchParams = { [key: string]: string | string[] | undefined };

function firstValue(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

function Notice({ tone, message }: { tone: "success" | "error"; message: string }) {
    const Icon = tone === "success" ? CheckCircle2 : TriangleAlert;
    return (
        <p
            role="status"
            className={
                tone === "success"
                    ? "flex items-center gap-2 rounded-lg border border-success/20 bg-success-soft px-4 py-2.5 text-sm text-success"
                    : "flex items-center gap-2 rounded-lg border border-danger/20 bg-danger-soft px-4 py-2.5 text-sm text-danger"
            }
        >
            <Icon aria-hidden className="size-4 shrink-0" />
            {message}
        </p>
    );
}

function SectionCard({
    icon: Icon,
    title,
    description,
    children,
}: {
    icon: typeof KeyRound;
    title: string;
    description: string;
    children: React.ReactNode;
}) {
    return (
        <section className="rounded-xl border border-line bg-surface shadow-card">
            <div className="flex items-start gap-3 border-b border-line px-5 py-4">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-muted text-ink-2 ring-1 ring-line">
                    <Icon aria-hidden className="size-4" />
                </span>
                <div>
                    <h2 className="text-[0.9375rem] font-semibold text-ink">{title}</h2>
                    <p className="text-sm text-ink-2">{description}</p>
                </div>
            </div>
            {children}
        </section>
    );
}

function LabeledInput({ id, label, children }: { id: string; label: string; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={id} className="text-sm font-medium text-ink">
                {label}
            </label>
            {children}
        </div>
    );
}

export default async function MlAccountPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
    const [accountStatus, credentials]: [MlAccountStatus, MlCredential[]] = await withSession((config) =>
        Promise.all([getMlAccountStatus(config), getMlCredentials(config)]),
    );

    const params = await searchParams;
    const banner = resolveConnectionBanner(firstValue(params.status), firstValue(params.reason));
    const credentialNotice = resolveCredentialNotice(firstValue(params.credentialUpdated), firstValue(params.credentialError));
    const accounts = connectedAccounts(accountStatus);
    const credentialsInUse = new Set(accounts.map((account) => account.credentialId));
    // Only a listed credential that no account uses can be edited; anything else renders the plain list.
    const editingCredential = resolveEditingCredential(credentials, firstValue(params.edit), credentialsInUse);

    return (
        <>
            <PageHeader title="Configurações" description="Integração com o Mercado Livre e credenciais do seu aplicativo." />

            <div className="space-y-6">
                {banner ? <Notice tone={banner.tone === "success" ? "success" : "error"} message={banner.message} /> : null}
                {credentialNotice ? (
                    <Notice tone={credentialNotice.tone === "success" ? "success" : "error"} message={credentialNotice.message} />
                ) : null}

                <SectionCard
                    icon={Link2}
                    title="Contas do Mercado Livre"
                    description="As contas de vendedor da loja. Vendas, separação, fichas e promoções juntam todas — cada ação usa a conta dona do anúncio."
                >
                    {accounts.length === 0 ? (
                        <div className="flex items-start gap-3 px-5 py-5">
                            <span aria-hidden className="mt-1.5 size-2.5 rounded-full bg-warning ring-4 ring-warning/15" />
                            <div>
                                <p className="text-sm font-semibold text-ink">Nenhuma conta conectada</p>
                                <p className="text-sm text-ink-2">
                                    {credentials.length === 0
                                        ? "Cadastre a credencial do seu app do Mercado Livre abaixo para conectar."
                                        : "Escolha uma credencial abaixo e clique em “Conectar com esta”."}
                                </p>
                            </div>
                        </div>
                    ) : (
                        <ul className="divide-y divide-line">
                            {accounts.map((account) => (
                                <li key={account.mlUserId} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-start gap-3">
                                        <span aria-hidden className="mt-1.5 size-2.5 rounded-full bg-success ring-4 ring-success/15" />
                                        <div>
                                            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                                                {account.nickname ?? `Usuário ML ${account.mlUserId}`}
                                                {account.primary ? <StatusBadge status="connected" label="Principal" /> : null}
                                            </p>
                                            <p className="text-sm text-ink-2">
                                                ID {account.mlUserId}, via “{account.credentialLabel}”.
                                            </p>
                                        </div>
                                    </div>
                                    <ConfirmActionDialog
                                        triggerLabel="Desconectar"
                                        title={`Desconectar ${account.nickname ?? "esta conta"}?`}
                                        description="Os tokens dessa conta serão apagados e a plataforma deixa de importar vendas e agir nos anúncios dela até você conectar de novo. As vendas já importadas continuam no histórico."
                                        confirmLabel="Desconectar"
                                        confirmVariant="destructive"
                                        action={disconnectMlAccountAction}
                                    >
                                        <input type="hidden" name="mlUserId" value={account.mlUserId} />
                                    </ConfirmActionDialog>
                                </li>
                            ))}
                        </ul>
                    )}
                    {credentials.length > 0 ? (
                        <div className="border-t border-line px-5 py-3 text-sm text-ink-2">
                            <p className="font-medium text-ink">Conectar outra conta</p>
                            <p>
                                Clique em “Conectar com esta” numa credencial abaixo. Antes, <strong>saia da conta atual no site do Mercado Livre</strong>{" "}
                                (ou use uma janela anônima) e entre com a outra conta — senão o Mercado Livre autoriza de novo a mesma.
                            </p>
                        </div>
                    ) : null}
                    <p className="flex items-center gap-2 rounded-b-xl border-t border-line bg-surface-muted px-5 py-2.5 text-xs text-ink-2">
                        <ShieldCheck aria-hidden className="size-3.5 text-success" />
                        Tokens ficam criptografados no servidor e são renovados automaticamente.
                    </p>
                </SectionCard>

                <SectionCard icon={KeyRound} title="Credenciais cadastradas" description="Apps do Mercado Livre (Client ID e Secret) usados para conectar.">
                    {credentials.length === 0 ? (
                        <EmptyState
                            icon={PlugZap}
                            title="Nenhuma credencial cadastrada"
                            description="Cadastre um app do Mercado Livre abaixo para poder conectar uma conta."
                        />
                    ) : (
                        <ul className="divide-y divide-line">
                            {credentials.map((credential) => {
                                const inUse = credentialsInUse.has(credential.id);
                                if (credential.id === editingCredential?.id) {
                                    return (
                                        <li key={credential.id} className="px-5 py-5">
                                            <form action={updateCredentialAction} className="space-y-4">
                                                <input type="hidden" name="credentialId" value={credential.id} />
                                                <div className="grid gap-4 sm:grid-cols-2">
                                                    <LabeledInput id="edit-label" label="Nome">
                                                        <Input id="edit-label" name="label" required defaultValue={credential.label} />
                                                    </LabeledInput>
                                                    <LabeledInput id="edit-clientId" label="Client ID">
                                                        <Input id="edit-clientId" name="clientId" required defaultValue={credential.clientId} />
                                                    </LabeledInput>
                                                </div>
                                                <LabeledInput id="edit-clientSecret" label="Client Secret">
                                                    <PasswordInput
                                                        id="edit-clientSecret"
                                                        name="clientSecret"
                                                        autoComplete="off"
                                                        placeholder="Deixe em branco para manter o atual"
                                                    />
                                                </LabeledInput>
                                                <div className="flex gap-2">
                                                    <Button type="submit" size="sm">
                                                        Salvar
                                                    </Button>
                                                    <Link href="/ml-account" className={buttonVariants({ variant: "outline", size: "sm" })}>
                                                        Cancelar
                                                    </Link>
                                                </div>
                                            </form>
                                        </li>
                                    );
                                }
                                return (
                                    <li key={credential.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                                        <div className="min-w-0">
                                            <p className="flex flex-wrap items-center gap-2 text-sm font-medium text-ink">
                                                {credential.label}
                                                {inUse ? <StatusBadge status="connected" label="Em uso" /> : null}
                                            </p>
                                            <p className="truncate font-mono text-xs text-ink-3">{credential.clientId}</p>
                                        </div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <form action={startMlConnection.bind(null, credential.id)}>
                                                <Button type="submit" variant={inUse ? "outline" : "default"} size="sm">
                                                    {accounts.length > 0 ? "Conectar conta com esta" : "Conectar com esta"}
                                                </Button>
                                            </form>
                                            {inUse ? (
                                                <Button type="button" variant="outline" size="sm" disabled title="Desconecte a conta para editar">
                                                    Editar
                                                </Button>
                                            ) : (
                                                <Link
                                                    href={`/ml-account?edit=${encodeURIComponent(credential.id)}`}
                                                    className={buttonVariants({ variant: "outline", size: "sm" })}
                                                >
                                                    Editar
                                                </Link>
                                            )}
                                            <ConfirmActionDialog
                                                triggerLabel="Excluir"
                                                triggerVariant="destructive-soft"
                                                title="Excluir credencial?"
                                                description={`A credencial "${credential.label}" (${credential.clientId}) e o Client Secret salvo serão removidos. Esta ação não pode ser desfeita.`}
                                                confirmLabel="Excluir"
                                                confirmVariant="destructive"
                                                action={deleteCredentialAction}
                                            >
                                                <input type="hidden" name="credentialId" value={credential.id} />
                                            </ConfirmActionDialog>
                                        </div>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                </SectionCard>

                <SectionCard icon={PlugZap} title="Cadastrar nova credencial" description="Crie um app em developers.mercadolivre.com.br e cole os dados aqui.">
                    <form action={createCredentialAction} className="space-y-4 px-5 py-5">
                        <div className="grid gap-4 sm:grid-cols-2">
                            <LabeledInput id="label" label="Nome">
                                <Input id="label" name="label" required placeholder="Ex.: Loja Principal" />
                            </LabeledInput>
                            <LabeledInput id="clientId" label="Client ID">
                                <Input id="clientId" name="clientId" required />
                            </LabeledInput>
                        </div>
                        <LabeledInput id="clientSecret" label="Client Secret">
                            <PasswordInput id="clientSecret" name="clientSecret" required autoComplete="off" />
                        </LabeledInput>
                        <Button type="submit">Cadastrar credencial</Button>
                    </form>
                </SectionCard>
            </div>
        </>
    );
}
