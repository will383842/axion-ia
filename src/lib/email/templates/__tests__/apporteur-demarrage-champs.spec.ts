import { describe, expect, it } from "vitest";

import { COPY_DEMARRAGE } from "../apporteur-demarrage";

describe("apporteur-demarrage : liste des champs du formulaire", () => {
  const [entreprise, personne] = COPY_DEMARRAGE.contratSigne.champs;
  it("l'adresse de l'établissement est rangée avec l'entreprise et le SIRET", () => {
    expect(entreprise).toContain("SIRET et l'adresse de l'établissement");
  });
  it("la ligne de la personne rencontrée ne parle plus d'adresse", () => {
    expect(personne).not.toContain("adresse de l'établissement");
  });
});
