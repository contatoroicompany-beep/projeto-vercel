const WEB_APP = "https://promos-ml-web.vercel.app";
const $ = (id) => document.getElementById(id);

function api(method, path, body) {
    return chrome.runtime.sendMessage({ type: "api", method, path, body });
}

async function render() {
    const { token } = await chrome.storage.local.get("token");
    $("connected").classList.toggle("hidden", !token);
    $("disconnected").classList.toggle("hidden", Boolean(token));
    if (!token) return;
    const result = await api("GET", "/extension/me");
    const list = $("accounts");
    list.textContent = "";
    if (!result.ok) {
        const item = document.createElement("li");
        item.textContent = result.status === 401 ? "Acesso revogado — conecte de novo." : "Plataforma indisponível agora.";
        list.append(item);
        if (result.status === 401) render();
        return;
    }
    for (const account of result.data.accounts) {
        const item = document.createElement("li");
        item.textContent = account.nickname ?? `Conta ${account.mlUserId}`;
        list.append(item);
    }
}

$("connect").addEventListener("click", () => {
    // The platform page receives this extension's id and hands the token back to it.
    chrome.tabs.create({ url: `${WEB_APP}/extension?ext=${chrome.runtime.id}` });
    window.close();
});

$("paste").addEventListener("click", async () => {
    const code = $("code").value.trim();
    if (!code.startsWith("pmx_")) {
        $("error").textContent = "Código inválido: ele começa com pmx_.";
        $("error").classList.remove("hidden");
        return;
    }
    await chrome.storage.local.set({ token: code });
    render();
});

$("disconnect").addEventListener("click", async () => {
    await chrome.storage.local.remove("token");
    render();
});

$("open").addEventListener("click", () => chrome.tabs.create({ url: WEB_APP }));

render();
