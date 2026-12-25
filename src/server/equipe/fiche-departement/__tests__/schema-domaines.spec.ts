import { describe, expect, it } from "vitest";
import { DOMAINES_AUTORISES, domaineAutorise, organismeDepuisUrl } from "../domaines";
import {
  CLES_SECTEURS,
  FicheDepartementSchema,
  codeValide,
  lireFicheJson,
  slugFicheDepartement,
} from "../schema";

const preuve = {
  url: "https://www.insee.fr/fr/statistiques/1",
  organisme: "Insee",
  extrait: "Population de l'Ain en 2022 : 679 000 habitants",
  consulteLe: "2026-12-21",
};

function fiche(surcharge: Record<string, unknown> = {}) {
  return {
    version: 1,
    code: "01",
    secteurs: [{ cle: CLES_SECTEURS[0], preuve }],
    metiers: [],
    villes: [],
    chiffres: [],
    controle: { le: "2026-12-21T10:00:00.000Z", essais: 0, prochainEssaiLe: null, motifs: [] },
    ...surcharge,
  };
}

describe("codes et slug", () => {
  it("accepte 2A, 01, 971 ; refuse 99 et ../x", () => {
    expect(codeValide("2A")).toBe(true);
    expect(codeValide("01")).toBe(true);
    expect(codeValide("971")).toBe(true);
    expect(codeValide("99")).toBe(false);
    expect(codeValide("../x")).toBe(false);
    expect(codeValide(undefined)).toBe(false);
    expect(codeValide("2a")).toBe(false);
  });
  it("slug en minuscules, jamais pour un code inconnu", () => {
    expect(slugFicheDepartement("2A")).toBe("fiche-departement-2a");
    expect(slugFicheDepartement("01")).toBe("fiche-departement-01");
    expect(() => slugFicheDepartement("99")).toThrow();
    expect(() => slugFicheDepartement("../x")).toThrow();
  });
});

describe("schéma de la fiche", () => {
  it("accepte une fiche bien formée", () => {
    expect(FicheDepartementSchema.safeParse(fiche()).success).toBe(true);
  });
  it("refuse une clé de secteur inconnue", () => {
    const r = FicheDepartementSchema.safeParse(fiche({ secteurs: [{ cle: "pirate", preuve }] }));
    expect(r.success).toBe(false);
  });
  it("refuse un code inconnu, un champ en trop et une preuve en http", () => {
    expect(FicheDepartementSchema.safeParse(fiche({ code: "99" })).success).toBe(false);
    expect(FicheDepartementSchema.safeParse(fiche({ prose: "texte libre" })).success).toBe(false);
    const http = { ...preuve, url: "http://www.insee.fr/x" };
    expect(
      FicheDepartementSchema.safeParse(
        fiche({ secteurs: [{ cle: CLES_SECTEURS[0], preuve: http }] }),
      ).success,
    ).toBe(false);
  });
  it("refuse un extrait de plus de 300 caractères et un libellé de chiffre hors liste", () => {
    const long = { ...preuve, extrait: "a".repeat(301) };
    expect(
      FicheDepartementSchema.safeParse(
        fiche({ secteurs: [{ cle: CLES_SECTEURS[0], preuve: long }] }),
      ).success,
    ).toBe(false);
    const chiffre = {
      id: "population",
      libelle: "Libellé inventé",
      valeur: 1,
      unite: "habitants",
      perimetre: "departement",
      annee: 2022,
      preuve,
    };
    expect(FicheDepartementSchema.safeParse(fiche({ chiffres: [chiffre] })).success).toBe(false);
  });
  it("lireFicheJson : JSON invalide = null", () => {
    expect(lireFicheJson({ n: 1 })).toBeNull();
    expect(lireFicheJson(null)).toBeNull();
    expect(lireFicheJson(fiche())).not.toBeNull();
  });
});

describe("liste blanche des domaines", () => {
  it.each([
    "https://www.insee.fr/fr/statistiques/1",
    "https://insee.fr/x",
    "https://www.francetravail.org/x",
    "https://www.isere.gouv.fr/Actualites",
    "https://cci.fr/",
  ])("accepte %s", (u) => expect(domaineAutorise(u)).toBe(true));
  it.each([
    "http://insee.fr",
    "https://insee.fr.pirate.com/x",
    "https://x@pirate.com/",
    "https://insee.fr@pirate.com/",
    "https://pirate.com/insee.fr",
    "https://notinsee.fr/",
    "https://insee.fr:8443/",
    "javascript:alert(1)",
    "",
    "pas une adresse",
  ])("refuse %s", (u) => expect(domaineAutorise(u)).toBe(false));
});

describe("sources exclues (point 8)", () => {
  it.each([
    "https://data.gouv.fr/fr/datasets/x",
    "https://www.data.gouv.fr/fr/datasets/x",
    "https://annuaire-entreprises.data.gouv.fr/entreprise/x",
    "https://entreprise.data.gouv.fr/x",
    "https://recherche-entreprises.api.gouv.fr/search",
    "https://lannuaire.service-public.fr/x",
    "https://www.societe.com/societe/x.html",
    "https://www.pappers.fr/x",
    "https://annuaire.insee.fr/x",
  ])("refuse %s", (u) => {
    expect(domaineAutorise(u)).toBe(false);
    expect(organismeDepuisUrl(u)).toBeNull();
  });
  it("les outils web ne reçoivent que la liste autorisée : data.gouv.fr n'y est pas en clair", () => {
    // `blocked_domains` ne se combine pas avec `allowed_domains` : le contrôle seul exclut ces sources.
    expect(DOMAINES_AUTORISES).not.toContain("data.gouv.fr");
  });
});

describe("organisme déduit du domaine (point 9)", () => {
  it.each([
    ["https://www.insee.fr/fr/statistiques/1", "Insee"],
    ["https://statistiques.francetravail.org/x", "France Travail"],
    ["https://www.urssaf.fr/x", "Urssaf"],
    ["https://www.cci.fr/x", "CCI"],
    ["https://www.artisanat.fr/x", "Chambre de métiers et de l'artisanat"],
    ["https://www.banque-france.fr/x", "Banque de France"],
    ["https://www.isere.gouv.fr/x", "Services de l'État"],
  ])("%s → %s", (u, o) => expect(organismeDepuisUrl(u)).toBe(o));
});
