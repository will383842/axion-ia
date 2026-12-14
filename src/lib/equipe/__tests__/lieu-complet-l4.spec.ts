import { describe, expect, it } from "vitest";
import { buildPersonCollaborateurJsonLd } from "@/lib/seo/collaborateur-jsonld";
import { libelleLieuComplet, nomRegionDuDepartement } from "../departements";
import { titreFicheV2 } from "../depuis-membre";
import { phraseLieu } from "../presence";

const nantes = { nom: "Camille", accord: "f" as const, ville: "Nantes", departement: "44" };
const masquee = { nom: "Camille", accord: "f" as const, departement: "44" };

describe("L4 : lieu complet (ville, département, région)", () => {
  it("libellé : Nantes → Loire-Atlantique (44), Pays de la Loire", () => {
    expect(libelleLieuComplet("Nantes", "44")).toBe(
      "Nantes, Loire-Atlantique (44), Pays de la Loire",
    );
    expect(libelleLieuComplet("Paris", "75")).toBe("Paris (75), Île-de-France");
    expect(libelleLieuComplet("Nantes", null)).toBe("Nantes");
    expect(nomRegionDuDepartement("99")).toBeNull();
  });
  it("phraseLieu porte département et région ; ville masquée : département seul", () => {
    expect(phraseLieu("Camille", { ville: "Nantes", departement: "44" })).toContain(
      "Nantes, Loire-Atlantique (44), Pays de la Loire",
    );
    const seul = phraseLieu("Camille", { departement: "44" }) ?? "";
    expect(seul).toContain("Loire-Atlantique");
    expect(seul).not.toContain("Pays de la Loire");
  });
  it("titre ≤ 60 avec le département", () => {
    const t = titreFicheV2(nantes);
    expect(t.length).toBeLessThanOrEqual(60);
    expect(t).toContain("Loire-Atlantique");
  });
  it("ville masquée : département seul dans le titre", () => {
    expect(titreFicheV2(masquee)).toContain("Loire-Atlantique");
  });
  it("JSON-LD : City → département → région ; areaServed ville, département, région, France ; pas d'adresse", () => {
    const fiche = {
      ...nantes,
      slug: "camille-nantes",
      categorie: "apporteur",
      fonction: "x",
      reponseQui: "y",
      afficherSurCarte: false,
    } as never;
    const noeud = buildPersonCollaborateurJsonLd(fiche, {
      v2: { secteurs: [], langues: [] },
      liens: {},
    } as never) as Record<string, unknown>;
    expect(noeud.workLocation).toEqual({
      "@type": "City",
      name: "Nantes",
      containedInPlace: {
        "@type": "AdministrativeArea",
        name: "Loire-Atlantique",
        containedInPlace: { "@type": "AdministrativeArea", name: "Pays de la Loire" },
      },
    });
    expect((noeud.areaServed as Array<{ name: string }>).map((z) => z.name)).toEqual([
      "Nantes",
      "Loire-Atlantique",
      "Pays de la Loire",
      "Angers",
      "Le Mans",
      "Saint-Nazaire",
      "La Roche-sur-Yon",
      "Cholet",
      "Saint-Herblain",
      "Les Sables-d'Olonne",
      "France",
    ]);
    expect(JSON.stringify(noeud)).not.toContain("PostalAddress");
  });

  it("JSON-LD ville masquée : workLocation = département ; areaServed = région et grandes villes (G9)", () => {
    const fiche = {
      ...masquee,
      slug: "camille-loire-atlantique",
      categorie: "apporteur",
      fonction: "x",
      reponseQui: "y",
      afficherSurCarte: false,
    } as never;
    const noeud = buildPersonCollaborateurJsonLd(fiche, {
      v2: { secteurs: [], langues: [] },
      liens: {},
    } as never) as Record<string, unknown>;
    const texte = JSON.stringify(noeud);
    expect((noeud.workLocation as Record<string, unknown>)["@type"]).toBe("AdministrativeArea");
    expect(texte).not.toContain("PostalAddress");
    const zones = (noeud.areaServed as Array<{ name: string }>).map((z) => z.name);
    expect(zones).toContain("Loire-Atlantique");
    expect(zones).toContain("Pays de la Loire");
    expect(zones).toContain("Angers");
  });
  it("Corse : Ajaccio → 2A Corse-du-Sud, région Corse", () => {
    expect(libelleLieuComplet("Ajaccio", "2A")).toBe("Ajaccio, Corse-du-Sud (2A), Corse");
    expect(nomRegionDuDepartement("2B")).toBe("Corse");
  });
  it("outre-mer : 974 La Réunion", () => {
    expect(libelleLieuComplet("Saint-Denis", "974")).toContain("La Réunion (974)");
    expect(nomRegionDuDepartement("974")).toBe("La Réunion");
  });
  it("arrondissements : Paris, Lyon, Marseille ont leur département et leur région", () => {
    expect(libelleLieuComplet("Paris", "75")).toBe("Paris (75), Île-de-France");
    expect(libelleLieuComplet("Lyon", "69")).toBe("Lyon, Rhône (69), Auvergne-Rhône-Alpes");
    expect(libelleLieuComplet("Marseille", "13")).toBe(
      "Marseille, Bouches-du-Rhône (13), Provence-Alpes-Côte d'Azur",
    );
  });
  it("homonyme dans phraseLieu : sans département, aucune région n'est inventée", () => {
    const p = phraseLieu("Camille", { ville: "Saint-Pierre", departement: null }) ?? "";
    expect(p).toContain("Saint-Pierre");
    expect(p).not.toMatch(/\(\d|Région|Auvergne|Grand Est/);
  });
  it("département inconnu : omis, jamais inventé", () => {
    expect(libelleLieuComplet("Nantes", "99")).toBe("Nantes");
    expect(phraseLieu("Camille", { ville: "Nantes", departement: "99" })).toContain(
      "Nantes et intervient",
    );
  });
});
