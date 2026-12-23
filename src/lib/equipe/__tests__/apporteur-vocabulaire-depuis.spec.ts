/**
 * Fiche d'un collaborateur (catégorie « apporteur ») : l'intitulé libre n'est JAMAIS public ; on dit
 * « collaboratrice / collaborateur d'Axion-IA.com » ; la mention « depuis <mois année> » n'existe que si
 * le contrat est contresigné par Axion-IA.com.
 */
import { describe, expect, it } from "vitest";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import { THOMAS_V2 } from "../__fixtures__/thomas-v2";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { fichePublique } from "../regles";
import { SITE_URL } from "@/lib/seo";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import {
  contientInterditV3,
  metaSeoV3,
  META_BESOIN_MAX,
  META_BESOIN_MIN,
  titreSeoV3,
} from "../titre-meta-v3";

const D = new Date("2026-11-01T10:00:00Z");
const INTERDITS_PUBLIC =
  /apporteu|ind[eé]pendant|\br[eé]seau\b|commercia|freelance|salari[eé]|employ[eé]/i;
const JOB = "Apporteuse d'affaires indépendante, réseau commercial";

function membre(sur: Partial<MembrePublic> = {}): MembrePublic {
  const f = CAMILLE_V2;
  return {
    slug: "camille",
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: JOB,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: f.categoryAnswers,
    questionnaireVersion: "v2",
    linkedinUrl: null,
    websiteUrl: null,
    citySlug: f.ville.toLowerCase(),
    afficherVille: true,
    departmentCode: f.departementCode,
    locationLabel: f.ville,
    latitude: null,
    longitude: null,
    showOnMap: true,
    photoKind: "avatar",
    photoUrl256: null,
    photoUrl1024: null,
    photoAlt: null,
    photoConsentAt: null,
    linkedinConsentAt: null,
    publishedAt: D,
    updatedAt: D,
    ...sur,
  };
}

const CONTRESIGNE = new Date("2026-12-14T10:00:00Z");

describe("fiche d'un apporteur : le jobTitle n'est jamais public", () => {
  const { fiche, contenu } = ficheDepuisMembre(membre(), { arriveeLe: CONTRESIGNE });
  const publique = fichePublique(fiche)!;
  const graphe = buildGrapheCollaborateur(publique, contenu);
  const jsonld = JSON.stringify(graphe);

  it("titre : « Camille, votre contact IA à <ville> », sans intitulé", () => {
    expect(contenu.titreSeo).toMatch(/^Camille, votre contact IA .*à .* · Axion-IA\.com$/);
    expect(contenu.titreSeo).not.toContain("Apporteuse");
    expect(contenu.titreSeo.length).toBeLessThanOrEqual(60);
  });

  it("méta de 140 à 158 signes, avec la mention d'arrivée en mois", () => {
    expect(contenu.metaDescription.length).toBeGreaterThanOrEqual(META_BESOIN_MIN);
    expect(contenu.metaDescription.length).toBeLessThanOrEqual(META_BESOIN_MAX);
    expect(contenu.metaDescription).toContain("depuis décembre 2026");
    // Forme courte (la méta tient en 158 signes) ; la marque garde sa casse dans la méta indexée.
    expect(contenu.metaDescription).toContain("Collaboratrice depuis décembre 2026");
    expect(contenu.metaDescription).toContain("Axion-IA.com");
    expect(contenu.metaDescription).not.toMatch(/axion-ia\.com/);
    expect(contenu.titreSeo).not.toMatch(/depuis/);
  });

  it("sous-titre : la mention « depuis », accordée", () => {
    expect(contenu.sousTitre).toBe("Dans l'équipe depuis décembre 2026");
    // Accord neutre : les deux formes, jamais « du réseau ».
    const neutre = ficheDepuisMembre(
      membre({
        categoryAnswers: {
          ...CAMILLE_V2.categoryAnswers,
          commun: { ...CAMILLE_V2.categoryAnswers.commun, presenteeComme: "neutre" },
        } as MembrePublic["categoryAnswers"],
      }),
      { arriveeLe: CONTRESIGNE },
    );
    // Même texte aux trois accords : aucun accord à rater.
    expect(neutre.contenu.sousTitre).toBe("Dans l'équipe depuis décembre 2026");
  });

  it("aucun mot interdit dans le titre, la méta, le sous-titre, l'identité ni le JSON-LD", () => {
    for (const t of [
      contenu.titreSeo,
      contenu.metaDescription,
      contenu.sousTitre,
      ...contenu.identite.map((l) => `${l.terme} ${l.valeur}`),
      jsonld,
    ]) {
      expect(t).not.toMatch(INTERDITS_PUBLIC);
    }
    expect(contenu.identite.some((l) => l.terme === "Fonction")).toBe(false);
  });

  it("JSON-LD : jobTitle générique, rôle daté AAAA-MM, ni worksFor ni alumniOf", () => {
    const personne = (graphe as Array<Record<string, unknown>>).find(
      (n) => n["@type"] === "Person",
    )!;
    expect(personne["jobTitle"]).toBe("Collaboratrice d'Axion-IA.com");
    expect(personne["memberOf"]).toEqual({
      "@type": "OrganizationRole",
      memberOf: { "@id": `${SITE_URL}/#organization` },
      roleName: "Collaboratrice d'Axion-IA.com",
      startDate: "2026-12",
    });
    expect(personne["affiliation"]).toEqual({ "@id": `${SITE_URL}/#organization` });
    expect(jsonld).not.toContain("worksFor");
    expect(jsonld).not.toContain("alumniOf");
    const page = (graphe as Array<Record<string, unknown>>).find(
      (n) => n["@type"] === "ProfilePage",
    )!;
    expect(String(page["name"])).toMatch(/^Camille, collaboratrice Axion-IA\.com/);
  });
});

describe("mention « depuis » : seulement si contresigné", () => {
  it("sans contresignature : rien (ni sous-titre daté, ni startDate, ni mois dans la méta)", () => {
    const { fiche, contenu } = ficheDepuisMembre(membre());
    expect(contenu.v2?.arrivee).toBeUndefined();
    expect(contenu.sousTitre).toBe("");
    expect(contenu.metaDescription).not.toMatch(/depuis [a-zéû]+ \d{4}/);
    const jsonld = JSON.stringify(buildGrapheCollaborateur(fichePublique(fiche)!, contenu));
    expect(jsonld).not.toContain("startDate");
  });

  it("accord masculin", () => {
    const m = membre({
      slug: "thomas",
      firstName: THOMAS_V2.prenom,
      categoryAnswers: THOMAS_V2.categoryAnswers,
      departmentCode: THOMAS_V2.departementCode,
      locationLabel: THOMAS_V2.ville,
      citySlug: THOMAS_V2.ville.toLowerCase(),
    });
    const { contenu } = ficheDepuisMembre(m, { arriveeLe: CONTRESIGNE });
    expect(contenu.sousTitre).toBe("Dans l'équipe depuis décembre 2026");
  });

  it("bord de mois : le 1er à 00 h 30 Paris reste le mois suivant", () => {
    const { contenu } = ficheDepuisMembre(membre(), {
      arriveeLe: new Date("2026-11-30T23:30:00Z"),
    });
    expect(contenu.v2?.arrivee?.aaaaMm).toBe("2026-12");
  });
});

describe("titre-meta-v3 : interdits", () => {
  it.each([
    "Apporteuse d'affaires",
    "du réseau Axion-IA.com",
    "agent commercial",
    "freelance",
    "salarié",
    "employée",
    "collaboratrice depuis 2026",
  ])("« %s » est interdit", (t) => {
    expect(contientInterditV3(t)).toBe(true);
  });

  it("le mois est permis, l'année seule non", () => {
    expect(contientInterditV3("collaboratrice d'Axion-IA.com depuis décembre 2026")).toBe(false);
  });

  it("un intitulé interdit est écarté du titre et de la méta", () => {
    const e = { slug: "x", nom: "Léa", fonction: "Commerciale freelance", ville: "Nantes" };
    expect(titreSeoV3(e)).not.toMatch(/commercia|freelance/i);
    expect(metaSeoV3(e)).not.toMatch(/commercia|freelance/i);
  });
});
