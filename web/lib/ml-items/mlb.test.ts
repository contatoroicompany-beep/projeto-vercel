import { describe, expect, it } from "vitest";
import { isValidMlb } from "./mlb";

describe("isValidMlb", () => {
    it.each(["MLB1", "MLB5281244167"])("accepts %s", (value) => {
        expect(isValidMlb(value)).toBe(true);
    });

    it.each(["", "MLB", "mlb123", "MLB12x", "MLB123/../x", " MLB123", "MLB123\n"])(
        "rejects %j",
        (value) => {
            expect(isValidMlb(value)).toBe(false);
        },
    );
});
