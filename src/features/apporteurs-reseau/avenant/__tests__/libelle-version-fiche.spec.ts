import { describe, expect, it } from "vitest";

import { libelleVersionFiche } from "../libelle-version-fiche";

const jour = (d: Date) => `jour-${d.toISOString().slice(0, 10)}`;
const E1 = new Date("2026-12-01T00:00:00Z");
const E2 = new Date("2027-02-01T00:00:00Z");
const base = { versionSignee: "2.6", jour, cibleParDefaut: "2.8" };

describe("libellé de la version sur la fiche console", () => {
  it("sans avenant, ou avec un n° 1 seul : les libellés d'avant, mot pour mot", () => {
    expect(libelleVersionFiche({ ...base, ligne: null, effetLigne: null })).toBe("Contrat 2.6");
    expect(
      libelleVersionFiche({
        ...base,
        ligne: { statut: "propose", versionCible: "2.8" },
        effetLigne: null,
      }),
    ).toBe("Contrat 2.6");
    expect(
      libelleVersionFiche({
        ...base,
        ligne: { statut: "accepte", versionCible: "2.8" },
        effetLigne: null,
      }),
    ).toBe("Contrat 2.6 (avenant 2.8 accepté, à enregistrer)");
    expect(
      libelleVersionFiche({
        ...base,
        ligne: { statut: "enregistre", versionCible: "2.8" },
        effetLigne: E1,
      }),
    ).toBe("Contrat 2.6 → 2.8 (avenant du jour-2026-12-01)");
  });

  it("n° 2 enregistré seul (signé 2.9) : même libellé qu'avant, version cible 2.11", () => {
    expect(
      libelleVersionFiche({
        ...base,
        versionSignee: "2.9",
        ligne: { statut: "enregistre", versionCible: "2.11" },
        effetLigne: E2,
      }),
    ).toBe("Contrat 2.9 → 2.11 (avenant du jour-2027-02-01)");
  });

  it("n° 1 enregistré puis n° 2 proposé : la version en vigueur RÉELLE, puis la proposition", () => {
    const l = libelleVersionFiche({
      ...base,
      ligne: { statut: "propose", versionCible: "2.11" },
      effetLigne: null,
      precedent: { versionCible: "2.8", effet: E1 },
    });
    expect(l).toBe(
      "Contrat 2.6 → 2.8 (avenant du jour-2026-12-01) — avenant 2.11 proposé, en cours",
    );
  });

  it("n° 1 enregistré puis n° 2 accepté : à enregistrer", () => {
    expect(
      libelleVersionFiche({
        ...base,
        ligne: { statut: "accepte", versionCible: "2.11" },
        effetLigne: null,
        precedent: { versionCible: "2.8", effet: E1 },
      }),
    ).toBe("Contrat 2.6 → 2.8 (avenant du jour-2026-12-01) — avenant 2.11 accepté, à enregistrer");
  });

  it("n° 1 enregistré puis n° 2 refusé ou retiré : la version en vigueur reste affichée, sans proposition", () => {
    expect(
      libelleVersionFiche({
        ...base,
        ligne: { statut: "decline", versionCible: "2.11" },
        effetLigne: null,
        precedent: { versionCible: "2.8", effet: E1 },
      }),
    ).toBe("Contrat 2.6 → 2.8 (avenant du jour-2026-12-01)");
  });

  it("version signée illisible : aucun libellé", () => {
    expect(
      libelleVersionFiche({ ...base, versionSignee: null, ligne: null, effetLigne: null }),
    ).toBeNull();
  });
});
