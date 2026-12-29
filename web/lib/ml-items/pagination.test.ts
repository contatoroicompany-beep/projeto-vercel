import { describe, expect, it } from "vitest";
import { hasNextPage, ML_ITEMS_MAX_PAGE, pageRangeLabel, parsePageParam } from "./pagination";

describe("parsePageParam", () => {
    it.each([
        [undefined, 1],
        ["", 1],
        ["abc", 1],
        ["0", 1],
        ["-3", 1],
        ["1.5", 1],
        ["2", 2],
        ["20", 20],
        ["21", ML_ITEMS_MAX_PAGE],
    ])("parses %s as %s", (value, expected) => {
        expect(parsePageParam(value)).toBe(expected);
    });
});

describe("pageRangeLabel", () => {
    it("labels a full page", () => {
        expect(pageRangeLabel(1, 50, 312)).toBe("1–50 de 312");
    });

    it("labels a partial last page", () => {
        expect(pageRangeLabel(2, 50, 72)).toBe("51–72 de 72");
    });

    it("returns null past the last page", () => {
        expect(pageRangeLabel(3, 50, 72)).toBeNull();
    });

    it("returns null when there is nothing", () => {
        expect(pageRangeLabel(1, 50, 0)).toBeNull();
    });
});

describe("hasNextPage", () => {
    it("is true while more listings remain", () => {
        expect(hasNextPage(1, 50, 72)).toBe(true);
    });

    it("is false on the last page", () => {
        expect(hasNextPage(2, 50, 72)).toBe(false);
    });

    it("is false at the max page even with more listings", () => {
        expect(hasNextPage(ML_ITEMS_MAX_PAGE, 50, 5000)).toBe(false);
    });
});
