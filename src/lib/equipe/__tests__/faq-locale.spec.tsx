import { describe, expect, it } from "vitest";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { renderToStaticMarkup } from "react-dom/server";
import { FaqFiche } from "@/components/equipe/FaqFiche";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import { fichePublique } from "../index";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";
import { faqLocalisee, MOTS_MAX, MOTS_MIN, nbMots } from "../faq-locale";

const D = new Date("2026-11-01T10:00:00Z");
const REGION = { slug: "auvergne-rhone-alpes", nameFr: "Auvergne-Rhône-Alpes" };
const INTERDITS =
  /Axion-IA(?!\.com)|membre|indépendant|depuis 2023|généré par IA|Grenoble|prix|heures?\b|gratuit|chiffre d'affaires|3 fois|frais de déplacement|\d\s?€/i;

function membre(slug = "camille"): MembrePublic {
  const f = CAMILLE_V2;
  return {
    slug,
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: {
      commun: { presenteeComme: f.categoryAnswers.commun.presenteeComme },
      categorie: { ...f.categoryAnswers.categorie },
    },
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
  };
}

describe("FAQ localisée : toutes tailles et tous types d'organisations", () => {
  it("aucune réponse ne réduit le public à « TPE et de PME » ou « une TPE ou une PME »", () => {
    for (const slug of ["camille", "thomas", "a", "zoe-martin"]) {
      for (const q of faqLocalisee("Camille", slug, { ville: "Lyon", region: REGION })) {
        expect(q.answer).not.toMatch(/TPE et de PME|TPE ou une PME/);
        expect(nbMots(q.answer)).toBeGreaterThanOrEqual(MOTS_MIN);
        expect(nbMots(q.answer)).toBeLessThanOrEqual(MOTS_MAX);
      }
    }
  });
});

describe("FAQ localisée (P1-1)", () => {
  it("deux questions, ville et région citées, réponses de 40 à 60 mots, Journée IA en premier", () => {
    for (const slug of ["camille", "thomas", "a", "zoe-martin", "le-mans-1", "x9"]) {
      const q = faqLocalisee("Camille", slug, { ville: "Lyon", region: REGION });
      expect(q.map((x) => x.id)).toEqual(["faq-local-ville", "faq-local-region"]);
      expect(q[0]!.question).toBe("Qui peut m'aider à mettre l'IA dans mon entreprise à Lyon ?");
      expect(q[1]!.question).toBe(
        "Que peut faire l'IA pour une entreprise en Auvergne-Rhône-Alpes ?",
      );
      for (const x of q) {
        const n = nbMots(x.answer);
        expect(n, `${slug} ${x.id} : ${n} mots`).toBeGreaterThanOrEqual(MOTS_MIN);
        expect(n, `${slug} ${x.id} : ${n} mots`).toBeLessThanOrEqual(MOTS_MAX);
        expect(x.answer).toContain("Lyon");
        expect(x.answer).toContain("Auvergne-Rhône-Alpes");
        expect(x.answer).not.toMatch(INTERDITS);
        expect(x.answer.indexOf("Journée IA")).toBeLessThan(
          x.answer.indexOf("solutions concrètes"),
        );
        expect(x.origine).toBe("locale");
      }
    }
  });

  it("prépositions : au Mans, dans les Hauts-de-France ; Grenoble jamais", () => {
    const q = faqLocalisee("Léo", "leo", {
      ville: "Le Mans",
      region: { slug: "hauts-de-france", nameFr: "Hauts-de-France" },
    });
    expect(q[0]!.question).toContain("au Mans");
    expect(q[1]!.question).toContain("dans les Hauts-de-France");
    expect(faqLocalisee("Léo", "leo", { ville: "Grenoble" })).toEqual([]);
  });

  it("sans ville : seule la question de région", () => {
    expect(faqLocalisee("Léo", "leo", { region: REGION }).map((x) => x.id)).toEqual([
      "faq-local-region",
    ]);
  });

  it("la fiche porte les deux questions, FAQPage les balise, sans doublon, texte identique", () => {
    const { fiche, contenu } = ficheDepuisMembre(membre());
    const locales = contenu.faq.filter((q) => q.origine === "locale");
    expect(locales).toHaveLength(2);
    const pub = fichePublique(fiche)!;
    const g = buildGrapheCollaborateur(pub, contenu) as ReadonlyArray<Record<string, unknown>>;
    const faq = g.find((n) => n["@type"] === "FAQPage") as {
      mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }>;
    };
    const noms = faq.mainEntity.map((e) => e.name);
    expect(new Set(noms).size).toBe(noms.length);
    for (const l of locales) {
      const e = faq.mainEntity.find((x) => x.name === l.question);
      expect(e?.acceptedAnswer.text).toBe(l.answer);
    }
  });

  it("chaque question visible est un <h3>, sous un seul <h2>", () => {
    const { contenu } = ficheDepuisMembre(membre());
    const html = renderToStaticMarkup(<FaqFiche items={contenu.faq} />);
    expect((html.match(/<h3/g) ?? []).length).toBe(contenu.faq.length);
    expect(html).not.toMatch(/<h2/);
  });
});

describe("FAQ localisée : rendu de la fiche v2 (P1-1)", () => {
  it("la question localisée est un <h3> dans la FAQ rendue par la fiche, pas un <span>", async () => {
    const src = await import("node:fs").then((fs) =>
      fs.readFileSync("src/components/equipe/ProfilCollaborateur.tsx", "utf8"),
    );
    expect(src).not.toMatch(/questionsEnTitre=\{[^}]*\}/);
  });
});
