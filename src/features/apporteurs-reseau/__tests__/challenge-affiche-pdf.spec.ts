import { describe, expect, it } from "vitest";

import { nomFichierAffiche } from "../challenge-affiche-pdf";

describe("nom du fichier PDF de l'affiche", () => {
  it("mois et année du début, sans accent", () => {
    expect(nomFichierAffiche("2026-12-01")).toBe("axion-ia-com-challenge-decembre-2026.pdf");
    expect(nomFichierAffiche("2027-02-01")).toBe("axion-ia-com-challenge-fevrier-2027.pdf");
  });
  it("date illisible : nom neutre", () => {
    expect(nomFichierAffiche("n'importe quoi")).toBe("axion-ia-com-challenge.pdf");
  });
});
