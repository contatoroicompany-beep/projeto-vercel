export const MINIMUM_PASSWORD_LENGTH = 8;

export const PASSWORD_TOO_SHORT_MESSAGE = `A senha deve ter pelo menos ${MINIMUM_PASSWORD_LENGTH} caracteres.`;

/**
 * Local policy on the raw password. Supabase can no longer enforce length: with the pepper
 * it only ever sees the 44-character HMAC. Returns the message to show, or null.
 */
export function validatePasswordLength(password: string): string | null {
    return password.length >= MINIMUM_PASSWORD_LENGTH ? null : PASSWORD_TOO_SHORT_MESSAGE;
}
