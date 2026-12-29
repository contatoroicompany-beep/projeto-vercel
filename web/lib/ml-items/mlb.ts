/** Mirrors the API's `:mlb` validation so a malformed id 404s without a backend round trip. */
export function isValidMlb(value: string): boolean {
    return /^MLB\d+$/.test(value);
}
