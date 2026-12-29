import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { FALLBACK_PRESETS } from "../campaigns/new/_v2/preset-data";

describe("préréglages de secours", () => {
  it("aucun préréglage ne propose d'ETI", () => {
    expect(JSON.stringify(FALLBACK_PRESETS)).not.toMatch(/ETI|eti-pilier/);
  });
});

describe("assistant de campagne", () => {
  it("le choix de taille d'entreprise ne propose pas les ETI", () => {
    const source = readFileSync(
      path.join(__dirname, "../campaigns/new/_v2/CampaignWizardV2.tsx"),
      "utf8",
    );
    expect(source).toContain('options={WIZARD_COMPANY_SIZES.filter((o) => o.value !== "ETI")}');
  });
});
