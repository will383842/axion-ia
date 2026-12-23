import { describe, expect, it } from "vitest";

import { peutOuvrirDossierApporteur } from "@/server/auth/habilitations";

import { COORDONNEES_MASQUEES, coordonneesAffichables } from "../coordonnees-presentees";

const p = { personneEmail: "durand@acme.fr", personneTelephone: "0612345678" };

describe("coordonnées des personnes présentées (tiers)", () => {
  it("rôle autorisé : e-mail et téléphone visibles", () => {
    // Recette lot 2, D8 : affiché comme on le lit, le stockage reste inchangé.
    expect(coordonneesAffichables(p, true)).toBe("durand@acme.fr · 06 12 34 56 78");
    expect(coordonneesAffichables({ ...p, personneTelephone: null }, true)).toBe("durand@acme.fr");
  });

  it("téléphone stocké au format international : affiché en 06 39 98 12 34", () => {
    const q = { personneEmail: "a@b.fr" };
    expect(coordonneesAffichables({ ...q, personneTelephone: "+33639981234" }, true)).toBe(
      "a@b.fr · 06 39 98 12 34",
    );
    expect(coordonneesAffichables({ ...q, personneTelephone: "0033639981234" }, true)).toBe(
      "a@b.fr · 06 39 98 12 34",
    );
    // Hors France : tel quel.
    expect(coordonneesAffichables({ ...q, personneTelephone: "+41791234567" }, true)).toBe(
      "a@b.fr · +41791234567",
    );
  });

  it("rôle de consultation : ni e-mail ni téléphone", () => {
    const vu = coordonneesAffichables(p, false);
    expect(vu).toBe(COORDONNEES_MASQUEES);
    expect(vu).not.toContain("durand");
    expect(vu).not.toContain("0612");
  });

  it("la consultation (reader) ne passe pas la frontière du dossier apporteur", () => {
    expect(peutOuvrirDossierApporteur("reader")).toBe(false);
    expect(peutOuvrirDossierApporteur("admin")).toBe(true);
  });
});
