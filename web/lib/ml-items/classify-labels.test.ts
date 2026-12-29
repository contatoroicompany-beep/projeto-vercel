import { describe, expect, it } from "vitest";
import { CLASSIFY_BRANCH_LABELS, CLASSIFY_REASON_LABELS } from "./classify-labels";

describe("classify labels", () => {
    it("has a non-empty label for every reason", () => {
        for (const label of Object.values(CLASSIFY_REASON_LABELS)) {
            expect(label.trim()).not.toBe("");
        }
    });

    it("has a non-empty label for every branch", () => {
        for (const label of Object.values(CLASSIFY_BRANCH_LABELS)) {
            expect(label.trim()).not.toBe("");
        }
    });
});
