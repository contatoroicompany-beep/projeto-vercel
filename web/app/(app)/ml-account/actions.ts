"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
    ApiClientError,
    createMlCredential,
    deleteMlCredential,
    disconnectMlAccount,
    getMlAuthorizationUrl,
    updateMlCredential,
} from "@/lib/api-client";

async function requireSession() {
    const supabase = await createClient();
    const {
        data: { session },
    } = await supabase.auth.getSession();

    if (!session) {
        redirect("/login");
    }
    return session;
}

export async function startMlConnection(credentialId: string): Promise<void> {
    const session = await requireSession();

    let authorizationUrl: string;
    try {
        authorizationUrl = await getMlAuthorizationUrl(credentialId, {
            baseUrl: process.env.BACKEND_API_URL!,
            accessToken: session.access_token,
        });
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        throw error;
    }

    redirect(authorizationUrl);
}

export async function createCredentialAction(formData: FormData): Promise<void> {
    const session = await requireSession();

    const label = String(formData.get("label") ?? "");
    const clientId = String(formData.get("clientId") ?? "");
    const clientSecret = String(formData.get("clientSecret") ?? "");

    try {
        await createMlCredential(
            { label, clientId, clientSecret },
            { baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token },
        );
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        throw error;
    }

    redirect("/ml-account");
}

export async function deleteCredentialAction(formData: FormData): Promise<void> {
    const session = await requireSession();
    const credentialId = String(formData.get("credentialId") ?? "");

    try {
        await deleteMlCredential(credentialId, {
            baseUrl: process.env.BACKEND_API_URL!,
            accessToken: session.access_token,
        });
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        if (error instanceof ApiClientError && error.status === 409) {
            redirect("/ml-account?credentialError=in_use");
        }
        throw error;
    }

    redirect("/ml-account");
}

export async function updateCredentialAction(formData: FormData): Promise<void> {
    const session = await requireSession();
    const credentialId = String(formData.get("credentialId") ?? "");
    const label = String(formData.get("label") ?? "");
    const clientId = String(formData.get("clientId") ?? "");
    const clientSecret = String(formData.get("clientSecret") ?? "");

    try {
        await updateMlCredential(
            credentialId,
            // A blank secret means "keep the current one": omit it instead of sending "".
            { label, clientId, ...(clientSecret.trim() !== "" ? { clientSecret } : {}) },
            { baseUrl: process.env.BACKEND_API_URL!, accessToken: session.access_token },
        );
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        if (error instanceof ApiClientError && error.status === 409) {
            redirect("/ml-account?credentialError=in_use");
        }
        if (error instanceof ApiClientError && error.status === 404) {
            redirect("/ml-account?credentialError=not_found");
        }
        throw error;
    }

    redirect("/ml-account?credentialUpdated=1");
}

export async function disconnectMlAccountAction(formData?: FormData): Promise<void> {
    const session = await requireSession();
    const mlUserId = String(formData?.get("mlUserId") ?? "").trim() || undefined;

    try {
        await disconnectMlAccount(
            {
                baseUrl: process.env.BACKEND_API_URL!,
                accessToken: session.access_token,
            },
            mlUserId,
        );
    } catch (error) {
        if (error instanceof ApiClientError && error.status === 401) {
            redirect("/login");
        }
        throw error;
    }

    redirect("/ml-account?status=disconnected");
}
