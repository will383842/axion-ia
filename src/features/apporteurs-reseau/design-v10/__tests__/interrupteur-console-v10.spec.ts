import { afterEach, describe, expect, it, vi } from "vitest";

import { consoleV10Active } from "../interrupteur-console-v10";

describe("consoleV10Active : absent = éteint", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("est éteint quand la variable est absente", () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", undefined as unknown as string);
    expect(consoleV10Active()).toBe(false);
  });

  it.each(["false", "TRUE", "1", " true", "true ", "oui", ""])("« %s » reste éteint", (v) => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", v);
    expect(consoleV10Active()).toBe(false);
  });

  it("n'est allumé que par « true » exact, lu à chaque appel", () => {
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "true");
    expect(consoleV10Active()).toBe(true);
    vi.stubEnv("APPORTEUR_CONSOLE_V10_ENABLED", "false");
    expect(consoleV10Active()).toBe(false);
  });
});
