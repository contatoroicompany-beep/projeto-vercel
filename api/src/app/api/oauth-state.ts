import { createHmac, timingSafeEqual } from "node:crypto";
import { OAuthStateError } from "../../core/domain/errors.js";

const STATE_TTL_MS = 10 * 60 * 1000;

export interface OAuthStatePayload {
    userId: string;
    credentialId: string;
}

function base64url(input: Buffer | string): string {
    return Buffer.from(input).toString("base64url");
}

export function signOAuthState(userId: string, credentialId: string, secret: string): string {
    const payload = JSON.stringify({ userId, credentialId, exp: Date.now() + STATE_TTL_MS });
    const payloadB64 = base64url(payload);
    const signature = base64url(createHmac("sha256", secret).update(payloadB64).digest());
    return `${payloadB64}.${signature}`;
}

export function verifyOAuthState(state: string, secret: string): OAuthStatePayload {
    const [payloadB64, signature] = state.split(".");
    if (!payloadB64 || !signature) {
        throw new OAuthStateError("malformed state");
    }

    const expectedSignature = base64url(
        createHmac("sha256", secret).update(payloadB64).digest(),
    );
    const signatureBuf = Buffer.from(signature);
    const expectedBuf = Buffer.from(expectedSignature);
    if (
        signatureBuf.length !== expectedBuf.length ||
        !timingSafeEqual(signatureBuf, expectedBuf)
    ) {
        throw new OAuthStateError("invalid state signature");
    }

    const payload = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as {
        userId: string;
        credentialId: string;
        exp: number;
    };
    if (Date.now() > payload.exp) {
        throw new OAuthStateError("expired state");
    }

    return { userId: payload.userId, credentialId: payload.credentialId };
}
