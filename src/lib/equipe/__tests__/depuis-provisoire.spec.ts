import { describe, expect, it } from "vitest";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { ficheDepuisProvisoire, membreDepuisProvisoire } from "../depuis-provisoire";
import { fichePublique } from "..";
import { libelleRole } from "../libelle-role";
import { mentionDepuis } from "../depuis-arrivee";
import type { FicheProvisoirePublique } from "../provisoire-lecture";

const base: FicheProvisoirePublique = {
  slug: "alix",
  prenom: "Alix",
  departementCode: "85",
  ville: null,
  accord: "n",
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

/** Les textes de la page provisoire : rôle, « depuis », FAQ et données structurées. */
function page(accord: FicheProvisoirePublique["accord"]) {
  const { fiche, contenu } = ficheDepuisProvisoire({ ...base, accord });
  const pub = fichePublique(fiche)!;
  const graphe = buildGrapheCollaborateur(pub, contenu, { hub: null }) as unknown as Array<
    Record<string, unknown>
  >;
  return {
    role: libelleRole(pub),
    // La ligne « … depuis … » de la section d'arrivée (`SectionsPersonneA`).
    depuis: mentionDepuis(pub.accord, contenu.v2!.arrivee!),
    faq: JSON.stringify(contenu.faq),
    personne: graphe.find((n) => n["@type"] === "Person")!,
    tout: JSON.stringify([contenu, graphe]),
  };
}

describe("page provisoire : l'accord choisi en console", () => {
  it.each([
    ["f", "collaboratrice"],
    ["m", "collaborateur"],
  ] as const)("accord %s : rôle, « depuis », FAQ et données structurées", (accord, mot) => {
    const Mot = mot.charAt(0).toUpperCase() + mot.slice(1);
    const p = page(accord);
    expect(p.role).toBe(`${Mot} Axion-IA.com dans la Vendée`);
    expect(p.depuis).toBe(`${Mot} d'Axion-IA.com depuis novembre 2026`);
    expect(p.faq).not.toContain("ollaboratrice ou collaborateur");
    expect(p.personne["jobTitle"]).toBe(`${Mot} d'Axion-IA.com`);
    expect(p.tout).not.toContain("ollaboratrice ou collaborateur");
    expect(membreDepuisProvisoire({ ...base, accord }).categoryAnswers).toEqual({
      commun: { presenteeComme: mot },
    });
  });

  it("accord n : la page d'aujourd'hui, aucune réponse", () => {
    const p = page("n");
    expect(p.role).toBe("Collaborateur d'Axion-IA.com dans la Vendée");
    expect(p.depuis).toBe("Collaborateur d'Axion-IA.com depuis novembre 2026");
    expect(p.tout).toContain("ollaboratrice ou collaborateur");
    expect(p.personne["jobTitle"]).toBe("Collaborateur d'Axion-IA.com");
    expect(membreDepuisProvisoire(base).categoryAnswers).toEqual({});
  });
});
