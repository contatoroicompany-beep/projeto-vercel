import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { env } from "../../config/env.js";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH_BYTES = 12;
const AUTH_TAG_LENGTH_BYTES = 16;
const CIPHERTEXT_VERSION = "v1";

export function encrypt(plaintext: string, key: Buffer = env.TOKEN_ENCRYPTION_KEY): string {
    const iv = randomBytes(IV_LENGTH_BYTES);
    const cipher = createCipheriv(ALGORITHM, key, iv, { authTagLength: AUTH_TAG_LENGTH_BYTES });
    const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
    const authTag = cipher.getAuthTag();

    return [
        CIPHERTEXT_VERSION,
        iv.toString("base64"),
        authTag.toString("base64"),
        encrypted.toString("base64"),
    ].join(":");
}

export function decrypt(ciphertext: string, key: Buffer = env.TOKEN_ENCRYPTION_KEY): string {
    const parts = ciphertext.split(":");
    if (parts.length !== 4 || parts[0] !== CIPHERTEXT_VERSION) {
        throw new Error("Unrecognized ciphertext format — expected a v1 token-cipher ciphertext");
    }
    const [, ivBase64, authTagBase64, dataBase64] = parts;

    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivBase64, "base64"), {
        authTagLength: AUTH_TAG_LENGTH_BYTES,
    });
    decipher.setAuthTag(Buffer.from(authTagBase64, "base64"));
    const decrypted = Buffer.concat([
        decipher.update(Buffer.from(dataBase64, "base64")),
        decipher.final(),
    ]);

    return decrypted.toString("utf8");
}
