import { describe, expect, it } from "vitest";

import { diagnosticClesAnthropic } from "../anthropic-rotation-partagee";

describe("diagnosticClesAnthropic", () => {
  it("absente : aucune des 3 variables n'est renseignée (vides et espaces compris)", () => {
    expect(diagnosticClesAnthropic({})).toBe("absente");
    expect(diagnosticClesAnthropic({ ANTHROPIC_API_KEY: "", ANTHROPIC_API_KEY_2: "   " })).toBe(
      "absente",
    );
  });

  it("ok : une seule des 3 variables suffit, y compris la 2 ou la 3 sans la 1", () => {
    expect(diagnosticClesAnthropic({ ANTHROPIC_API_KEY: "k1" })).toBe("ok");
    expect(diagnosticClesAnthropic({ ANTHROPIC_API_KEY_2: "k2" })).toBe("ok");
    expect(diagnosticClesAnthropic({ ANTHROPIC_API_KEY_3: "k3" })).toBe("ok");
  });

  it("stub : seulement des clés de build (stub.invalid)", () => {
    expect(diagnosticClesAnthropic({ ANTHROPIC_API_KEY: "sk-stub.invalid" })).toBe("stub");
    expect(
      diagnosticClesAnthropic({
        ANTHROPIC_API_KEY: "stub.invalid",
        ANTHROPIC_API_KEY_2: "stub.invalid",
      }),
    ).toBe("stub");
  });

  it("ok : une clé de build n'empêche pas une vraie clé d'être vue", () => {
    expect(
      diagnosticClesAnthropic({ ANTHROPIC_API_KEY: "stub.invalid", ANTHROPIC_API_KEY_2: "k2" }),
    ).toBe("ok");
  });
});
