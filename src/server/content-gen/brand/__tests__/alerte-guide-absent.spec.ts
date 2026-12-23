// @vitest-environment node
/** AUD-L9b — décision pure : reporter la génération si le guide de conviction n'est pas chargé. */
import { describe, expect, it } from "vitest";
import {
  arretSansGuideActif,
  doitReporterSansGuide,
  texteAlerteGuideAbsent,
} from "../alerte-guide-absent";

describe("arretSansGuideActif", () => {
  it("éteint par défaut ; seule la chaîne exacte « true » allume", () => {
    expect(arretSansGuideActif({})).toBe(false);
    for (const v of ["", "false", "1", "TRUE", "True", " true", "true ", "oui"]) {
      expect(arretSansGuideActif({ CONTENU_ARRET_SANS_GUIDE_V1: v })).toBe(false);
    }
    expect(arretSansGuideActif({ CONTENU_ARRET_SANS_GUIDE_V1: "true" })).toBe(true);
  });
});

describe("doitReporterSansGuide", () => {
  it("interrupteur éteint : jamais, même guide absent", () => {
    expect(doitReporterSansGuide({})).toBe(false);
    expect(doitReporterSansGuide({ CONTENU_GUIDE_CONVICTION_V1: "true" })).toBe(false);
  });

  it("interrupteur allumé : seulement si le guide n'est pas chargé", () => {
    const allume = { CONTENU_ARRET_SANS_GUIDE_V1: "true" };
    expect(doitReporterSansGuide(allume)).toBe(true);
    expect(doitReporterSansGuide({ ...allume, CONTENU_GUIDE_CONVICTION_V1: "1" })).toBe(true);
    expect(doitReporterSansGuide({ ...allume, CONTENU_GUIDE_CONVICTION_V1: "true" })).toBe(false);
  });
});

describe("texteAlerteGuideAbsent", () => {
  it("court, nomme les deux réglages, sans adresse", () => {
    const t = texteAlerteGuideAbsent();
    expect(t).toContain("guide de conviction");
    expect(t).toContain("CONTENU_GUIDE_CONVICTION_V1");
    expect(t).toContain("CONTENU_ARRET_SANS_GUIDE_V1");
    expect(t).not.toMatch(/https?:\/\//);
    expect(t.length).toBeLessThan(400);
  });
});
