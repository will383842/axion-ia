import { describe, expect, it } from "vitest";
import {
  construireLigneSuivi,
  echeancesSuiviDues,
  joursDeEcheance,
  zeroImpressionJ90,
} from "../suivi-apres-publication";

const d = (s: string) => new Date(`${s}T00:00:00Z`);

describe("échéances J+28 / J+90", () => {
  it("aucune échéance avant J+28, puis J+28, puis J+90", () => {
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(), d("2026-11-28"))).toEqual([]);
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(), d("2026-11-29"))).toEqual(["j28"]);
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(), d("2027-01-30"))).toEqual(["j28", "j90"]);
  });

  it("une échéance déjà mesurée n'est plus due", () => {
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(["j28"]), d("2027-01-30"))).toEqual(["j90"]);
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(["j28", "j90"]), d("2027-03-01"))).toEqual(
      [],
    );
  });

  it("compare des jours calendaires UTC, pas des heures", () => {
    expect(
      echeancesSuiviDues(
        new Date("2026-11-01T23:00:00Z"),
        new Set(),
        new Date("2026-11-29T01:00:00Z"),
      ),
    ).toEqual(["j28"]);
  });

  it("une date invalide ne rend aucune échéance", () => {
    expect(echeancesSuiviDues(new Date("x"), new Set(), d("2027-01-30"))).toEqual([]);
    expect(echeancesSuiviDues(d("2026-11-01"), new Set(), new Date("x"))).toEqual([]);
  });

  it("les constantes J+28 / J+90 sont exportées", () => {
    expect(joursDeEcheance("j28")).toBe(28);
    expect(joursDeEcheance("j90")).toBe(90);
  });
});

describe("construireLigneSuivi", () => {
  const maintenant = d("2026-12-01");

  it("une mesure indisponible reste « indisponible », jamais 0", () => {
    const l = construireLigneSuivi({
      url: "https://axion-ia.com/fr/blog/a",
      echeance: "j28",
      mesure: null,
      maintenant,
    });
    expect(l.etat).toBe("indisponible");
    expect(l.impressions).toBeNull();
    expect(l.clics).toBeNull();
    expect(l.position).toBeNull();
    expect(l.mesureLe).toEqual(maintenant);
  });

  it("un zéro MESURÉ reste 0", () => {
    const l = construireLigneSuivi({
      url: "https://axion-ia.com/fr/blog/a",
      echeance: "j28",
      mesure: { impressions: 0, clics: 0, position: null },
      maintenant,
    });
    expect(l.etat).toBe("ok");
    expect(l.impressions).toBe(0);
    expect(l.clics).toBe(0);
    expect(l.position).toBeNull();
  });

  it("une mesure présente mais sans impressions reste « indisponible », jamais ok", () => {
    const l = construireLigneSuivi({
      url: "https://axion-ia.com/fr/blog/a",
      echeance: "j28",
      mesure: { impressions: null, clics: null, position: null },
      maintenant,
    });
    expect(l.etat).toBe("indisponible");
    expect(l.impressions).toBeNull();
    expect(l.clics).toBeNull();
    expect(l.position).toBeNull();
  });

  it("une valeur aberrante devient null, sans inventer un nombre", () => {
    const l = construireLigneSuivi({
      url: "https://axion-ia.com/fr/blog/a",
      echeance: "j90",
      mesure: { impressions: -1, clics: Number.NaN, position: 0 },
      maintenant,
    });
    expect(l.impressions).toBeNull();
    expect(l.clics).toBeNull();
    expect(l.position).toBeNull();
  });

  it("zéro impression J+90 seulement déclenche la revue d'élagage", () => {
    const j28 = construireLigneSuivi({
      url: "u",
      echeance: "j28",
      mesure: { impressions: 0, clics: 0, position: null },
      maintenant,
    });
    const j90 = construireLigneSuivi({
      url: "u",
      echeance: "j90",
      mesure: { impressions: 0, clics: 0, position: null },
      maintenant,
    });
    const indispo = construireLigneSuivi({
      url: "u",
      echeance: "j90",
      mesure: null,
      maintenant,
    });
    expect(zeroImpressionJ90(j28)).toBe(false);
    expect(zeroImpressionJ90(j90)).toBe(true);
    expect(zeroImpressionJ90(indispo)).toBe(false);
  });
});
