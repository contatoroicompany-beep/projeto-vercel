// Promos ML extension — panel on Mercado Livre pages.
// Everything is built with textContent (never innerHTML): listing data and AI text are shown as
// plain text, so nothing from the page, ML or the AI can inject markup here. The panel lives in a
// closed shadow root so ML's CSS can't reach it, nor this CSS reach ML.

(() => {
    if (window.__promosMl) return;
    window.__promosMl = true;

    const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
    const PCT = new Intl.NumberFormat("pt-BR", { style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const money = (cents) => BRL.format(cents / 100);
    const pct = (fraction) => PCT.format(fraction);

    const ERRORS = {
        not_connected: "Conecte a extensão à plataforma pelo ícone dela.",
        offline: "Sem conexão com a plataforma agora.",
        ai_limit: "O limite de sugestões de IA deste mês acabou.",
        ai_not_configured: "A IA ainda não foi configurada na plataforma.",
        ai_refused: "A IA não conseguiu sugerir para este anúncio.",
        ai_unavailable: "A IA está ocupada agora. Tente de novo em instantes.",
        not_owned: "Este anúncio não é de nenhuma das suas contas conectadas.",
        ml_account_not_linked: "Conecte sua conta do Mercado Livre na plataforma.",
    };
    const errorText = (result) => ERRORS[result?.data?.error] ?? "Algo deu errado. Tente de novo.";

    /** Listing id of the page: the item, never the catalog product (/p/MLB…). */
    function detectMlb(href) {
        const explicit = href.match(/(?:wid=|item_id[:=]|item_id%3A)MLB-?(\d{6,})/i);
        if (explicit) return `MLB${explicit[1]}`;
        const inPath = href.match(/(?<!\/p\/)MLB-?(\d{6,})/i);
        return inPath ? `MLB${inPath[1]}` : null;
    }

    function api(method, path, body) {
        return chrome.runtime.sendMessage({ type: "api", method, path, body });
    }

    function h(tag, props = {}, ...children) {
        const node = document.createElement(tag);
        for (const [key, value] of Object.entries(props)) {
            if (value === undefined || value === null || value === false) continue;
            if (key === "class") node.className = value;
            else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
            else if (key in node && key !== "style") node[key] = value;
            else node.setAttribute(key, value);
        }
        for (const child of children.flat()) {
            if (child === null || child === undefined || child === false) continue;
            node.append(child instanceof Node ? child : document.createTextNode(String(child)));
        }
        return node;
    }

    const CSS = `
      :host { all: initial; }
      * { box-sizing: border-box; font-family: -apple-system, "Segoe UI", Inter, Roboto, sans-serif; }
      .pill { position: fixed; right: 18px; bottom: 18px; z-index: 2147483646; display: flex; align-items: center; gap: 8px;
        padding: 9px 14px; border: 0; border-radius: 999px; background: #ffdb1f; color: #1c2330; font-size: 13px; font-weight: 700;
        box-shadow: 0 6px 20px rgba(0,0,0,.18); cursor: pointer; }
      .pill .dot { width: 9px; height: 9px; border-radius: 50%; background: #a3acb9; }
      .panel { position: fixed; right: 18px; bottom: 18px; z-index: 2147483647; width: 380px; max-height: calc(100vh - 36px);
        display: flex; flex-direction: column; background: #fff; color: #1c2330; border-radius: 14px; box-shadow: 0 12px 40px rgba(0,0,0,.25);
        font-size: 13px; line-height: 1.45; overflow: hidden; }
      .head { display: flex; align-items: center; gap: 8px; padding: 10px 14px; background: #ffdb1f; font-weight: 700; }
      .head .grow { flex: 1; min-width: 0; }
      .head small { display: block; font-weight: 500; color: #4a4a2a; font-size: 11px; }
      .x { border: 0; background: transparent; font-size: 18px; cursor: pointer; color: #1c2330; }
      .body { padding: 12px 14px 14px; overflow-y: auto; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px; }
      .kpi { background: #f3f5f8; border-radius: 10px; padding: 8px 10px; }
      .kpi b { display: block; font-size: 15px; }
      .kpi span { font-size: 11px; color: #5b6676; text-transform: uppercase; letter-spacing: .03em; }
      .great b { color: #1a8a49; } .ok b { color: #9a7400; } .risk b { color: #c8322f; }
      .note { margin: 8px 0; padding: 8px 10px; border-radius: 8px; background: #fff6d6; color: #6b5200; font-size: 12px; }
      .note.err { background: #fde8e7; color: #a32522; }
      .note.good { background: #e3f5ea; color: #16683a; }
      h3 { margin: 14px 0 6px; font-size: 13px; }
      button.primary, button.secondary { width: 100%; padding: 9px 12px; border: 0; border-radius: 9px; font-weight: 700; font-size: 13px; cursor: pointer; }
      button.primary { background: #2463eb; color: #fff; }
      button.secondary { background: #eef1f5; color: #1c2330; margin-top: 6px; }
      button:disabled { opacity: .55; cursor: wait; }
      input[type=text], textarea { width: 100%; padding: 7px 9px; border: 1px solid #ccd3dd; border-radius: 8px; font-size: 12.5px; color: #1c2330; }
      textarea { min-height: 120px; resize: vertical; }
      .sug { border: 1px solid #e3e7ee; border-radius: 10px; padding: 8px 10px; margin-bottom: 8px; }
      .sug label { display: flex; gap: 8px; align-items: flex-start; font-weight: 600; cursor: pointer; }
      .sug .was { color: #7a8596; text-decoration: line-through; font-size: 12px; margin: 4px 0; word-break: break-word; }
      .sug .why { color: #5b6676; font-size: 12px; margin-top: 4px; }
      .count { margin-left: auto; font-size: 11px; color: #7a8596; font-weight: 500; }
      ul.warn { margin: 4px 0 8px; padding-left: 18px; color: #6b5200; font-size: 12px; }
      a { color: #2463eb; }
      .muted { color: #7a8596; font-size: 11.5px; }
    `;

    const host = h("div", { id: "promos-ml-extension" });
    const root = host.attachShadow({ mode: "closed" });
    root.append(h("style", {}, CSS));
    const mount = h("div");
    root.append(mount);
    document.documentElement.append(host);

    let current = null; // { mlb, insight }
    let open = false;

    function render(...nodes) {
        mount.replaceChildren(...nodes);
    }

    function zoneClass(insight) {
        if (!insight?.margin || insight.margin.currentPct === undefined) return "";
        return insight.margin.zone === "comfortable" ? "great" : insight.margin.zone === "attention" ? "ok" : "risk";
    }

    function pill() {
        const insight = current?.insight;
        const color =
            insight?.owned && insight.margin?.currentPct !== undefined
                ? { great: "#22a55a", ok: "#f5c518", risk: "#e23d3d" }[zoneClass(insight)]
                : "#a3acb9";
        const label =
            insight?.owned && insight.margin?.currentPct !== undefined
                ? `Margem ${pct(insight.margin.currentPct)}`
                : insight && !insight.owned
                  ? "Concorrente"
                  : "Promos ML";
        return h("button", { class: "pill", title: "Abrir painel Promos ML", onclick: () => ((open = true), draw()) }, h("span", { class: "dot", style: `background:${color}` }), label);
    }

    function header(title, subtitle) {
        return h(
            "div",
            { class: "head" },
            h("div", { class: "grow" }, title, subtitle ? h("small", {}, subtitle) : null),
            h("button", { class: "x", title: "Fechar", onclick: () => ((open = false), draw()) }, "×"),
        );
    }

    function draw() {
        if (!current) return render();
        if (!open) return render(pill());
        const { insight, error } = current;
        if (error) {
            return render(
                h(
                    "div",
                    { class: "panel" },
                    header("Promos ML", current.mlb),
                    h(
                        "div",
                        { class: "body" },
                        h("div", { class: "note err" }, error.text),
                        error.code === "not_connected"
                            ? h("button", { class: "primary", onclick: () => chrome.runtime.sendMessage({ type: "open-platform", path: "/extension" }) }, "Conectar na plataforma")
                            : null,
                    ),
                ),
            );
        }
        if (!insight) return render(h("div", { class: "panel" }, header("Promos ML", current.mlb), h("div", { class: "body" }, "Carregando…")));
        if (!insight.owned) {
            return render(
                h(
                    "div",
                    { class: "panel" },
                    header("Anúncio de outro vendedor", insight.mlb),
                    h(
                        "div",
                        { class: "body" },
                        h("div", { class: "grid" }, kpi("Preço", money(insight.price)), kpi("Vendidos", String(insight.soldQuantity))),
                        h("p", { class: "muted" }, "A margem e a IA aparecem nos anúncios das suas contas conectadas."),
                    ),
                ),
            );
        }
        render(h("div", { class: "panel" }, header(insight.title, `${insight.mlb} · ${insight.account}`), h("div", { class: "body" }, ownedBody(insight))));
    }

    function kpi(label, value, cls = "") {
        return h("div", { class: `kpi ${cls}` }, h("span", {}, label), h("b", {}, value));
    }

    function ownedBody(insight) {
        const margin = insight.margin ?? {};
        const missing = insight.sheet?.missing ?? [];
        const parts = [
            h(
                "div",
                { class: "grid" },
                kpi("Preço atual", money(insight.price)),
                kpi("Margem agora", margin.currentPct !== undefined ? pct(margin.currentPct) : "—", zoneClass(insight)),
                kpi("Preço mínimo seguro", margin.minSafePrice !== undefined ? money(margin.minSafePrice) : "—"),
                kpi("Desconto máximo", margin.maxDiscountPct !== undefined ? pct(margin.maxDiscountPct) : "—"),
                kpi("Vendas 30 dias", insight.last30 ? `${insight.last30.units} un` : "—"),
                kpi("Faturamento 30d", insight.last30 ? money(insight.last30.revenue) : "—"),
            ),
        ];
        if (missing.length > 0) {
            parts.push(
                h(
                    "div",
                    { class: "note" },
                    "Ficha incompleta: a margem não pode ser calculada até preencher ",
                    missing.join(", "),
                    ". ",
                    h("a", { href: "#", onclick: (event) => (event.preventDefault(), chrome.runtime.sendMessage({ type: "open-platform", path: `/listing-sheets?mlb=${insight.mlb}` })) }, "Abrir ficha"),
                ),
            );
        }
        parts.push(aiSection(insight));
        return parts;
    }

    function aiSection(insight) {
        const box = h("div");
        const goal = h("input", { type: "text", placeholder: "Foco opcional (ex.: academia em casa, presente)", maxLength: 300 });
        const ask = h("button", { class: "primary" }, "✨ Melhorar anúncio com IA");
        ask.addEventListener("click", async () => {
            ask.disabled = true;
            ask.textContent = "A IA está analisando o anúncio… (até 1 min)";
            const result = await api("POST", `/ai/listing-copy/${insight.mlb}`, { goal: goal.value || null });
            ask.disabled = false;
            ask.textContent = "✨ Sugerir de novo";
            if (!result.ok) {
                box.replaceChildren(h("div", { class: "note err" }, errorText(result)));
                return;
            }
            box.replaceChildren(proposalView(insight, result.data));
        });
        return h("div", {}, h("h3", {}, "Título, descrição e ficha técnica"), goal, h("div", { style: "height:6px" }), ask, box);
    }

    function proposalView(insight, proposal) {
        const { suggestion, listing, usage } = proposal;
        const pick = { title: null, description: null, attributes: [] };
        const view = [];
        view.push(h("p", { class: "muted" }, `${usage.calls} de ${usage.limit} sugestões usadas este mês. Nada muda no Mercado Livre até você aplicar.`));

        if (suggestion.warnings.length > 0) view.push(h("ul", { class: "warn" }, suggestion.warnings.map((warning) => h("li", {}, warning))));

        if (suggestion.title) {
            const input = h("input", { type: "text", value: suggestion.title.suggested, maxLength: 60 });
            const count = h("span", { class: "count" }, `${input.value.length}/60`);
            input.addEventListener("input", () => (count.textContent = `${input.value.length}/60`));
            const check = h("input", { type: "checkbox", checked: true });
            pick.title = () => (check.checked ? input.value.trim() : null);
            view.push(
                h(
                    "div",
                    { class: "sug" },
                    h("label", {}, check, "Título", count),
                    h("div", { class: "was" }, listing.title),
                    input,
                    h("div", { class: "why" }, suggestion.title.reason),
                ),
            );
        }
        if (suggestion.description) {
            const area = h("textarea", {}, suggestion.description.suggested);
            const check = h("input", { type: "checkbox", checked: true });
            pick.description = () => (check.checked ? area.value : null);
            view.push(h("div", { class: "sug" }, h("label", {}, check, "Descrição"), area, h("div", { class: "why" }, suggestion.description.reason)));
        }
        for (const attribute of suggestion.attributes) {
            const check = h("input", { type: "checkbox", checked: attribute.confidence !== "baixa" });
            pick.attributes.push(() => (check.checked ? { id: attribute.id, value: attribute.suggested } : null));
            view.push(
                h(
                    "div",
                    { class: "sug" },
                    h("label", {}, check, `${attribute.name}: ${attribute.suggested}`),
                    attribute.current ? h("div", { class: "was" }, attribute.current) : null,
                    h("div", { class: "why" }, `${attribute.reason} (confiança ${attribute.confidence})`),
                ),
            );
        }
        if (!suggestion.title && !suggestion.description && suggestion.attributes.length === 0) {
            view.push(h("div", { class: "note good" }, "A IA não encontrou melhorias seguras para este anúncio."));
            return h("div", {}, view);
        }

        const result = h("div");
        const apply = h("button", { class: "primary" }, "Aplicar selecionados no Mercado Livre");
        apply.addEventListener("click", async () => {
            const changes = {};
            const title = pick.title?.();
            const description = pick.description?.();
            const attributes = pick.attributes.map((get) => get()).filter(Boolean);
            if (title) changes.title = title;
            if (description) changes.description = description;
            if (attributes.length) changes.attributes = attributes;
            if (Object.keys(changes).length === 0) return result.replaceChildren(h("div", { class: "note" }, "Marque ao menos uma sugestão."));
            const summary = [title && "título", description && "descrição", attributes.length && `${attributes.length} atributo(s)`].filter(Boolean).join(", ");
            if (!window.confirm(`Aplicar no anúncio ${insight.mlb}: ${summary}? A mudança vai direto para o Mercado Livre.`)) return;
            apply.disabled = true;
            apply.textContent = "Aplicando…";
            const outcome = await api("POST", `/listings/${insight.mlb}/apply-copy`, changes);
            apply.disabled = false;
            apply.textContent = "Aplicar selecionados no Mercado Livre";
            if (!outcome.ok) return result.replaceChildren(h("div", { class: "note err" }, errorText(outcome)));
            const label = { title: "Título", description: "Descrição", attributes: "Ficha técnica" };
            result.replaceChildren(
                ...Object.entries(outcome.data)
                    .filter(([, part]) => part.status !== "skipped")
                    .map(([key, part]) =>
                        part.status === "applied"
                            ? h("div", { class: "note good" }, `${label[key]}: aplicado. Recarregue a página para ver.`)
                            : h("div", { class: "note err" }, `${label[key]}: o Mercado Livre recusou — ${part.message}`),
                    ),
            );
        });
        view.push(apply, result);
        return h("div", {}, view);
    }

    async function load(mlb) {
        current = { mlb, insight: null, error: null };
        draw();
        const result = await api("GET", `/extension/listing/${mlb}`);
        if (current?.mlb !== mlb) return; // the seller navigated meanwhile
        if (!result.ok) current.error = { code: result.data?.error ?? "unknown", text: errorText(result) };
        else current.insight = result.data;
        draw();
    }

    // ML navigates without full reloads: watch the address.
    let lastHref = "";
    function check() {
        if (location.href === lastHref) return;
        lastHref = location.href;
        const mlb = detectMlb(location.href);
        if (!mlb) {
            current = null;
            open = false;
            return render();
        }
        if (mlb !== current?.mlb) {
            open = false;
            load(mlb);
        }
    }
    check();
    setInterval(check, 1000);
})();
