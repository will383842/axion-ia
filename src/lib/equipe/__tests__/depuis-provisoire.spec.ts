import { describe, expect, it } from "vitest";
import { ficheDepuisProvisoire } from "../depuis-provisoire";
import { fichePublique } from "..";
import { libelleRole } from "../libelle-role";
import type { FicheProvisoirePublique } from "../provisoire-lecture";

const base: FicheProvisoirePublique = {
  slug: "alix",
  prenom: "Alix",
  departementCode: "85",
  ville: null,
  signeAt: new Date("2026-11-15T10:00:00Z"),
  provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
};

describe("page générique = gabarit membre v2", () => {
  it("produit une fiche publique, prénom seul, avatar, sans champ personnel", () => {
    const { fiche, contenu } = ficheDepuisProvisoire(base);
    const pub = fichePublique(fiche);
    expect(pub).not.toBeNull();
    expect(pub!.nom).toBe("Alix");
    expect(pub!.photo).toBeUndefined();
    expect(pub!.fonction).toBe("");
    expect(pub!.ville).toBeUndefined();
    expect(pub!.departement).toBe("85");
    expect((contenu.sectionsCategorie ?? []).length + contenu.identite.length).toBeGreaterThan(0);
    const texte = JSON.stringify(contenu);
    expect(texte).not.toMatch(/apporteur/i);
    expect(libelleRole(pub!)).toBe("Collaborateur d'Axion-IA.com dans la Vendée");
  });
  it("affiche « depuis <mois année> » issu de la contresignature", () => {
    const { contenu } = ficheDepuisProvisoire(base);
    expect(JSON.stringify(contenu)).toContain("novembre 2026");
  });
  it("titre et description propres à chaque prénom", () => {
    const a = ficheDepuisProvisoire(base).contenu;
    const b = ficheDepuisProvisoire({
      ...base,
      slug: "noe",
      prenom: "Noé",
      departementCode: "29",
    }).contenu;
    expect(a.titreSeo).toContain("Alix");
    expect(b.titreSeo).toContain("Noé");
    expect(a.metaDescription).not.toBe(b.metaDescription);
  });
});
