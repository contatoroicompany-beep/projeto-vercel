export class InvalidPricingInputError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "InvalidPricingInputError";
    }
}

export class ProductCostNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "ProductCostNotFoundError";
    }
}

export class PricingParametersNotFoundError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "PricingParametersNotFoundError";
    }
}

export class UnknownFormulaVersionError extends Error {
    constructor(version: string) {
        super(`Unknown formula version: ${version}`);
        this.name = "UnknownFormulaVersionError";
    }
}

export class MLApiError extends Error {
    constructor(
        message: string,
        readonly status: number,
        readonly mlb: string,
        readonly mlErrorCode?: string,
    ) {
        super(message);
        this.name = "MLApiError";
    }
}

export class MLAuthError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "MLAuthError";
    }
}

export class MLAccountNotLinkedError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "MLAccountNotLinkedError";
    }
}

export class AuthenticationError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "AuthenticationError";
    }
}

export class OAuthStateError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "OAuthStateError";
    }
}

export class CredentialInUseError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "CredentialInUseError";
    }
}
