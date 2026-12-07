// PUB-3 : phrases de la ligne « Contrôle de la page publique » (fiche en console).
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { phraseControle } from "../controle-publication-lecture";

const base = {
  controleLe: new Date("2026-12-05T16:12:00.000Z"),
  statutHttp: 200,
  robotsOk: true,
  canoniqueOk: true,
  planDuSiteOk: true,
  attenduIndexable: true,
};

describe("phraseControle", () => {
  it("aucune ligne", () => {
    expect(phraseControle(null)).toBe("Contrôle de la page publique : pas encore fait.");
  });
  it("réussi", () => {
    expect(phraseControle({ ...base, resultat: "ok" })).toBe(
      "Contrôle de la page publique : réussi le 05/12 à 16h12.",
    );
  });
  it("en échec, avec les points", () => {
    expect(phraseControle({ ...base, resultat: "echec", statutHttp: 404 })).toBe(
      "Contrôle de la page publique : en échec le 05/12 à 16h12 (la page ne répond pas normalement (code 404)).",
    );
    expect(phraseControle({ ...base, resultat: "echec", planDuSiteOk: false })).toContain(
      "la page n'est pas dans le plan du site",
    );
  });
});
