// Promos ML extension — service worker.
// Keeps the extension's own access token (issued by the platform, revocable there) and is the
// only part that talks to the API: content scripts ask it through messages, so the token never
// reaches the Mercado Livre page.

const DEFAULT_API = "https://promos-ml-api.vercel.app";
const WEB_APP = "https://promos-ml-web.vercel.app";

async function settings() {
    const { token = null, apiUrl = DEFAULT_API } = await chrome.storage.local.get(["token", "apiUrl"]);
    return { token, apiUrl };
}

async function callApi(method, path, body) {
    const { token, apiUrl } = await settings();
    if (!token) return { ok: false, status: 401, data: { error: "not_connected" } };
    try {
        const response = await fetch(`${apiUrl}${path}`, {
            method,
            headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
            body: body ? JSON.stringify(body) : undefined,
        });
        const data = await response.json().catch(() => ({}));
        if (response.status === 401) await chrome.storage.local.remove("token"); // revoked on the platform
        return { ok: response.ok, status: response.status, data };
    } catch {
        return { ok: false, status: 0, data: { error: "offline" } };
    }
}

// The platform's "Conectar extensão" page hands the token over directly.
chrome.runtime.onMessageExternal.addListener((message, sender, sendResponse) => {
    const fromPlatform = sender.url && (sender.url.startsWith(WEB_APP) || sender.url.startsWith("http://localhost:3000"));
    if (!fromPlatform || message?.type !== "connect" || typeof message.token !== "string" || !message.token.startsWith("pmx_")) {
        sendResponse({ ok: false });
        return;
    }
    const apiUrl = typeof message.apiUrl === "string" && /^https:\/\//.test(message.apiUrl) ? message.apiUrl : DEFAULT_API;
    chrome.storage.local.set({ token: message.token, apiUrl }).then(() => sendResponse({ ok: true }));
    return true;
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "api") {
        callApi(message.method ?? "GET", message.path, message.body).then(sendResponse);
        return true;
    }
    if (message?.type === "status") {
        settings().then(({ token }) => sendResponse({ connected: Boolean(token) }));
        return true;
    }
    if (message?.type === "open-platform") {
        chrome.tabs.create({ url: `${WEB_APP}${message.path ?? "/"}` });
        sendResponse({ ok: true });
    }
    return false;
});
