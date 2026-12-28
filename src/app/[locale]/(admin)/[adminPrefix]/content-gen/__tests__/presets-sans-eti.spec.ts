import { describe, expect, it } from "vitest";

import { FALLBACK_PRESETS } from "../campaigns/new/_v2/preset-data";

describe("préréglages de secours", () => {
  it("aucun préréglage ne propose d'ETI", () => {
    expect(JSON.stringify(FALLBACK_PRESETS)).not.toMatch(/ETI|eti-pilier/);
  });
});
