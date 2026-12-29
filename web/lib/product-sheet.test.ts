import { describe, expect, it } from "vitest";
import { parseProductSheet } from "./product-sheet";

describe("parseProductSheet", () => {
    it("reads sku/nome/custo/imposto headers in any order with pt-BR numbers", () => {
        const sheet = "Nome;SKU;Custo;Imposto\nKit 6 verde;kit6-tat-verde;30,72;11,20\n;SEM-CUSTO;;";

        expect(parseProductSheet(sheet).rows).toEqual([
            { sku: "kit6-tat-verde", name: "Kit 6 verde", cost: 3072, taxRate: 0.112 },
            { sku: "SEM-CUSTO" },
        ]);
    });

    it("reads the Mercado Turbo export (CUSTO;IMPOSTO;SKU, dot decimals) and treats 0,00 as not informed", () => {
        const sheet = "CUSTO;IMPOSTO;SKU\n30.72;11.20;KIT6-TAT-50X50X10-VERDE\n0.00;11.20;KIT20-TAT-1X1X30-AZUL/VERM";

        expect(parseProductSheet(sheet).rows).toEqual([
            { sku: "KIT6-TAT-50X50X10-VERDE", cost: 3072, taxRate: 0.112 },
            { sku: "KIT20-TAT-1X1X30-AZUL/VERM", taxRate: 0.112, zeroCost: true },
        ]);
    });

    it("reads headerless sku;custo;imposto lines and tab pastes", () => {
        expect(parseProductSheet("A;10;5").rows).toEqual([{ sku: "A", cost: 1000, taxRate: 0.05 }]);
        expect(parseProductSheet("sku\tcusto\nB\t1.234,50").rows).toEqual([{ sku: "B", cost: 123450 }]);
    });
});
