import { describe, expect, it } from "vitest";
import { routeAccessFor } from "./route-access";

describe("routeAccessFor", () => {
    it.each(["/login", "/signup", "/login/", "/signup/anything", "/forgot-password", "/forgot-password/"])(
        "%s is public_only",
        (pathname) => {
            expect(routeAccessFor(pathname)).toBe("public_only");
        },
    );

    it.each(["/auth/confirm", "/auth/confirm/", "/reset-password", "/reset-password/"])(
        "%s is always reachable",
        (pathname) => {
            expect(routeAccessFor(pathname)).toBe("always");
        },
    );

    it.each(["/", "/dashboard", "/ml-account", "/loginx", "/auth", "/auth/other"])(
        "%s is protected",
        (pathname) => {
            expect(routeAccessFor(pathname)).toBe("protected");
        },
    );
});
