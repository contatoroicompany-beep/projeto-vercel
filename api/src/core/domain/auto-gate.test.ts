import { describe, expect, it } from "vitest";
import { DEFAULT_CONTROLS, evaluateAutoGate, type AccountControls } from "./auto-gate.js";

const on: AccountControls = { ...DEFAULT_CONTROLS, autoEnabled: true };

describe("evaluateAutoGate", () => {
    it("nasce desligado: sem linha no banco nada entra sozinho", () => {
        expect(evaluateAutoGate(DEFAULT_CONTROLS, 0)).toEqual({ allowed: false, reason: "auto_disabled" });
    });
    it("liga somente quando o automático foi ligado", () => {
        expect(evaluateAutoGate(on, 0)).toEqual({ allowed: true });
    });
    it("a parada geral vale mesmo com o automático ligado", () => {
        expect(evaluateAutoGate({ ...on, stopAll: true }, 0)).toEqual({ allowed: false, reason: "stopped" });
    });
    it("respeita o limite diário nos extremos", () => {
        expect(evaluateAutoGate({ ...on, dailyLimit: 3 }, 2)).toEqual({ allowed: true });
        expect(evaluateAutoGate({ ...on, dailyLimit: 3 }, 3)).toEqual({ allowed: false, reason: "daily_limit_reached" });
        expect(evaluateAutoGate({ ...on, dailyLimit: 0 }, 0)).toEqual({ allowed: false, reason: "daily_limit_reached" });
    });
});
