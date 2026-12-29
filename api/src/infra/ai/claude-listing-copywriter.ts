import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { z } from "zod";
import type { CopywriterResult, ListingCopySuggestion, ListingCopywriter } from "../../core/ports/listing-copywriter.js";
import type { CategoryAttribute, ListingContent } from "../../core/ports/ml-listing-content-client.js";

/** ML rejects longer titles in almost every category. */
export const ML_TITLE_MAX = 60;
const MODEL = "claude-opus-5-5";

const SuggestionSchema = z.object({
    title: z.object({ suggested: z.string(), reason: z.string() }).nullable(),
    description: z.object({ suggested: z.string(), reason: z.string() }).nullable(),
    attributes: z.array(
        z.object({
            id: z.string(),
            name: z.string(),
            current: z.string().nullable(),
            suggested: z.string(),
            reason: z.string(),
            confidence: z.enum(["alta", "media", "baixa"]),
        }),
    ),
    warnings: z.array(z.string()),
});

const SYSTEM = `Você é especialista em anúncios do Mercado Livre Brasil e otimiza anúncios de um vendedor para vender mais na busca do ML, sem riscos para a conta.

Regras do Mercado Livre que você sempre respeita:
- Título: no máximo ${ML_TITLE_MAX} caracteres. Ordem que funciona na busca: produto + marca + modelo + características principais (medida, cor, material, quantidade do kit). Sem palavras proibidas ou inúteis: "promoção", "oferta", "frete grátis", "lançamento", "original", "barato", símbolos, CAIXA ALTA inteira, nomes de outras marcas ou de concorrentes.
- Descrição: texto puro (o ML não aceita HTML nem markdown). Sem telefone, e-mail, links, redes sociais ou menção a pagamento fora do ML. Comece pelo benefício, depois especificações em linhas curtas, conteúdo da embalagem, uso e cuidados, e garantia só se o anúncio já informar.
- Atributos (ficha técnica): preencha só o que está vazio ou errado E que o próprio anúncio comprova (título, descrição ou outros atributos). Nunca invente medida, peso, material, certificação ou garantia. Se o atributo aceita uma lista fechada de valores, use exatamente um deles. Se faltar um dado importante que você não pode comprovar, não sugira valor: coloque em "warnings" pedindo para o vendedor confirmar.

Como responder:
- Escreva em português do Brasil, com a linguagem de quem compra.
- Se o título atual já é bom, devolva "title": null. O mesmo vale para "description".
- Em cada sugestão, "reason" explica em uma frase curta por que ela vende mais ou evita problema.
- Use "warnings" também para riscos que você notar (poucas fotos, título que promete o que a descrição não confirma, termos que o ML pode moderar).`;

function prompt(listing: ListingContent, categoryAttributes: CategoryAttribute[], goal: string | null): string {
    const filled = new Map(listing.attributes.map((attribute) => [attribute.id, attribute.value]));
    // The attributes worth the AI's attention: required ones and the ones still empty, closed lists included.
    const relevant = categoryAttributes
        .filter((attribute) => attribute.required || !filled.get(attribute.id))
        .slice(0, 60)
        .map((attribute) => ({
            id: attribute.id,
            nome: attribute.name,
            obrigatorio: attribute.required,
            valor_atual: filled.get(attribute.id) ?? null,
            ...(attribute.values.length > 0 ? { valores_aceitos: attribute.values } : {}),
        }));
    return [
        `Anúncio ${listing.mlb} (categoria ${listing.categoryId}, ${listing.listingType === "gold_pro" ? "Premium" : "Clássico"}, ${listing.soldQuantity} vendidos, ${listing.pictures} fotos, preço R$ ${(listing.price / 100).toFixed(2)}).`,
        listing.soldQuantity > 0
            ? "Atenção: o anúncio já tem vendas; o ML costuma bloquear a troca de título nesses casos. Ainda assim sugira o melhor título, e avise em warnings."
            : "",
        goal ? `Pedido do vendedor: ${goal}` : "",
        `<titulo_atual>${listing.title}</titulo_atual>`,
        `<descricao_atual>${listing.description || "(sem descrição)"}</descricao_atual>`,
        `<atributos_preenchidos>${JSON.stringify(listing.attributes.filter((attribute) => attribute.value))}</atributos_preenchidos>`,
        `<atributos_da_categoria_para_revisar>${JSON.stringify(relevant)}</atributos_da_categoria_para_revisar>`,
    ]
        .filter(Boolean)
        .join("\n\n");
}

/** Never let a suggestion through that ML would refuse or that breaks the rules above. */
export function sanitizeSuggestion(raw: ListingCopySuggestion, categoryAttributes: CategoryAttribute[]): ListingCopySuggestion {
    const warnings = [...raw.warnings];
    let title = raw.title;
    if (title && title.suggested.trim().length > ML_TITLE_MAX) {
        warnings.push(`O título sugerido passou de ${ML_TITLE_MAX} caracteres e foi descartado.`);
        title = null;
    }
    const byId = new Map(categoryAttributes.map((attribute) => [attribute.id, attribute]));
    const attributes = raw.attributes.filter((attribute) => {
        const known = byId.get(attribute.id);
        if (!known) return false;
        if (known.values.length > 0 && !known.values.includes(attribute.suggested)) {
            warnings.push(`"${known.name}": valor sugerido fora da lista aceita pelo ML — confira manualmente.`);
            return false;
        }
        return attribute.suggested.trim() !== "" && attribute.suggested !== attribute.current;
    });
    return { ...raw, title: title ? { ...title, suggested: title.suggested.trim() } : null, attributes, warnings };
}

export class ClaudeListingCopywriter implements ListingCopywriter {
    private client: Anthropic | null = null;

    constructor(private readonly apiKey: string | undefined = process.env.ANTHROPIC_API_KEY) {}

    /** Created on first use: the API boots without a key, and only the AI feature reports it missing. */
    private getClient(): Anthropic {
        if (!this.apiKey) throw new CopywriterNotConfiguredError();
        this.client ??= new Anthropic({ apiKey: this.apiKey });
        return this.client;
    }

    async suggest(input: { listing: ListingContent; categoryAttributes: CategoryAttribute[]; goal: string | null }): Promise<CopywriterResult> {
        const response = await this.getClient().beta.messages.parse({
            model: MODEL,
            max_tokens: 16000,
            // A policy decline on Opus 5.5 is re-run server-side on a fallback model instead of failing.
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            output_config: { effort: "medium", format: betaZodOutputFormat(SuggestionSchema) },
            system: [{ type: "text", text: SYSTEM, cache_control: { type: "ephemeral" } }],
            messages: [{ role: "user", content: prompt(input.listing, input.categoryAttributes, input.goal) }],
        });
        if (response.stop_reason === "refusal") {
            throw new CopywriterRefusedError();
        }
        if (!response.parsed_output) {
            throw new Error(`copywriter returned no structured output (stop_reason: ${response.stop_reason})`);
        }
        return {
            suggestion: sanitizeSuggestion(response.parsed_output, input.categoryAttributes),
            usage: { inputTokens: response.usage.input_tokens, outputTokens: response.usage.output_tokens },
        };
    }
}

export class CopywriterNotConfiguredError extends Error {
    constructor() {
        super("ANTHROPIC_API_KEY is not configured");
        this.name = "CopywriterNotConfiguredError";
    }
}

export class CopywriterRefusedError extends Error {
    constructor() {
        super("the AI declined to rewrite this listing");
        this.name = "CopywriterRefusedError";
    }
}
