import { Decimal } from "decimal.js";

export type Cents = number & { readonly __brand: "Cents" };

export function toCents(value: number): Cents {
    if (!Number.isSafeInteger(value)) {
        throw new RangeError(`Value is not a safe integer number of cents: ${value}`);
    }
    return value as Cents;
}

export function reaisStringToCents(value: string): Cents {
    return toCents(new Decimal(value).times(100).toNumber());
}

export function centsToReaisString(cents: Cents): string {
    return new Decimal(cents).dividedBy(100).toFixed(2);
}

export function reaisNumberToCents(value: number): Cents {
    if (!Number.isFinite(value)) {
        throw new RangeError(`Value is not a finite number of reais: ${value}`);
    }
    return toCents(new Decimal(value.toFixed(2)).times(100).toNumber());
}

export function centsToReaisNumber(cents: Cents): number {
    return new Decimal(cents).dividedBy(100).toNumber();
}
