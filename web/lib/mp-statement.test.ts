import { describe, expect, it } from "vitest";
import { parseMpStatement, parseStatementAmount, parseStatementDate } from "./mp-statement";

describe("statement field parsing", () => {
    it("reads Brazilian and ISO dates", () => {
        expect(parseStatementDate("02-09-2026")).toBe("2026-09-02");
        expect(parseStatementDate("02/09/2026 10:00")).toBe("2026-09-02");
        expect(parseStatementDate("2026-09-02T10:11:12.000-04:00")).toBe("2026-09-02");
        expect(parseStatementDate("saldo")).toBeNull();
    });

    it("reads pt-BR and dotted amounts with sign", () => {
        expect(parseStatementAmount("1.234,56")).toBe(123456);
        expect(parseStatementAmount("-1234.56")).toBe(-123456);
        expect(parseStatementAmount("R$ -12,30")).toBe(-1230);
    });
});

describe("parseMpStatement", () => {
    it("finds the header after summary rows and skips non-movement lines", () => {
        const csv = [
            "INITIAL_BALANCE;CREDITS;DEBITS;FINAL_BALANCE",
            "100,00;50,00;-10,00;140,00",
            "RELEASE_DATE;TRANSACTION_TYPE;REFERENCE_ID;TRANSACTION_NET_AMOUNT;PARTIAL_BALANCE",
            "02-09-2026;Liberação de dinheiro;123;43,72;143,72",
            "02-09-2026;Tarifa de envio;;-1,99;141,73",
            ";Total;;;",
        ].join("\n");

        expect(parseMpStatement(csv)).toEqual({
            lines: [
                { releaseDate: "2026-09-02", description: "Liberação de dinheiro", referenceId: "123", amount: 4372 },
                { releaseDate: "2026-09-02", description: "Tarifa de envio", referenceId: null, amount: -199 },
            ],
            skipped: 1,
            error: null,
        });
    });

    it("explains when the file isn't a statement", () => {
        expect(parseMpStatement("a,b\n1,2").error).toMatch(/colunas de data e valor/);
    });
});
