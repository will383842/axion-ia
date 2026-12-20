import { describe, expect, it } from "vitest";
import { buildGrapheCollaborateur } from "@/lib/seo/collaborateur-jsonld";
import { CAMILLE_V2 } from "../__fixtures__/camille-v2";
import type { FicheV2Fixture } from "../__fixtures__/camille-v2";
import { THOMAS_V2 } from "../__fixtures__/thomas-v2";
import { fichePublique } from "../index";
import { ficheDepuisMembre, type MembrePublic } from "../depuis-membre";

const D = new Date("2026-11-01T10:00:00Z");

function membre(f: FicheV2Fixture, retirer: string[] = [], accord?: string): MembrePublic {
  const categorie = { ...f.categoryAnswers.categorie };
  for (const id of retirer) delete categorie[id];
  return {
    slug: f.prenom.toLowerCase(),
    category: "apporteur",
    firstName: f.prenom,
    organizationName: null,
    jobTitle: f.jobTitle,
    headline: null,
    bioMd: f.bioMd,
    skills: [],
    languages: [...f.languages],
    categoryAnswers: {
      commun: { presenteeComme: accord ?? f.categoryAnswers.commun.presenteeComme },
      categorie,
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

const SECTEURS = [
  "secteur_1_nom",
  "secteur_1_phrase",
  "secteur_2_nom",
  "secteur_2_phrase",
  "secteur_3_nom",
  "secteur_3_phrase",
];

function graphe(m: MembrePublic, indexable: boolean) {
  const { fiche, contenu } = ficheDepuisMembre(m);
  const pub = fichePublique(fiche);
  if (!pub) throw new Error("fiche refusée");
  return buildGrapheCollaborateur(pub, contenu, { indexable }) as ReadonlyArray<
    Record<string, unknown>
  >;
}
const faqPage = (g: ReadonlyArray<Record<string, unknown>>) =>
  g.find((n) => n["@type"] === "FAQPage") as
    { mainEntity: Array<{ name: string; acceptedAnswer: { text: string } }> } | undefined;

describe("FAQ v2 (GAB-8)", () => {
  it("libellés exacts, accord féminin (Camille)", () => {
    const { contenu } = ficheDepuisMembre(membre(CAMILLE_V2));
    expect(contenu.faq.filter((q) => q.origine !== "client").map((q) => q.question)).toEqual([
      "Pourquoi Camille a-t-elle choisi de travailler avec Axion-IA.com ?",
      "Comment Camille est-elle venue à l'IA ?",
      "Quels secteurs Camille connaît-elle ?",
      "Que peut changer concrètement Axion-IA.com dans mon entreprise avec Camille ?",
      expect.stringMatching(/^Qui peut m'aider à mettre l'IA dans mon entreprise /),
      expect.stringMatching(/^Que peut faire l'IA pour une entreprise /),
      "Comment joindre Camille ?",
    ]);
    expect(contenu.faq.filter((q) => q.origine !== "client").map((q) => q.origine)).toEqual([
      "personne",
      "personne",
      "personne",
      "commun",
      "locale",
      "locale",
      "commun",
    ]);
    expect(contenu.faq.filter((q) => q.origine !== "client")[6]!.answer).toBe(
      "Avec le bouton « Écrire à Camille » de cette page, en quelques lignes et sans engagement. Votre message est enregistré au nom de Camille, et Axion-IA.com organise la suite avec vous.",
    );
  });

  it("accord masculin (Thomas) : il, venu", () => {
    const q = ficheDepuisMembre(membre(THOMAS_V2))
      .contenu.faq.filter((q) => q.origine !== "client")
      .map((x) => x.question);
    expect(q[0]).toBe("Pourquoi Thomas a-t-il choisi de travailler avec Axion-IA.com ?");
    expect(q[1]).toBe("Comment Thomas est-il venu à l'IA ?");
    expect(q[2]).toBe("Quels secteurs Thomas connaît-il ?");
  });

  it("accord neutre : le prénom remplace le pronom", () => {
    const q = ficheDepuisMembre(membre(CAMILLE_V2, [], "autre"))
      .contenu.faq.filter((q) => q.origine !== "client")
      .map((x) => x.question);
    expect(q[0]).toBe("Pourquoi Camille a choisi de travailler avec Axion-IA.com ?");
    expect(q.join(" ")).not.toMatch(/-elle|-il|venue|venu /);
  });

  it("secteurs de la liste : « La santé : … », jamais deux « : » par ligne, finit par « tous les secteurs. », 80 mots au plus", () => {
    const f: FicheV2Fixture = {
      ...CAMILLE_V2,
      categoryAnswers: {
        ...CAMILLE_V2.categoryAnswers,
        categorie: {
          ...CAMILLE_V2.categoryAnswers.categorie,
          secteur_1_nom: "Santé : cabinets médicaux et paramédicaux",
          secteur_1_phrase: "Je connais les cabinets : les journées sont longues.".replace(
            ":",
            ",",
          ),
          secteur_2_nom: "Droit : avocats, notaires, huissiers",
          secteur_3_nom: "Bâtiment et travaux publics",
          secteur_3_phrase: "Je connais les chantiers, leurs devis et leurs plannings serrés.",
          secteur_4_nom: "Autre",
        },
      },
    };
    const r = ficheDepuisMembre(membre(f)).contenu.faq.find((q) => q.id === "faq-secteurs")!;
    expect(r.answer).toContain("La santé : ");
    expect(r.answer).toContain("Le droit : ");
    expect(
      r.answer.endsWith("Ce sont des exemples. Axion-IA.com accompagne tous les secteurs."),
    ).toBe(true);
    for (const phrase of r.answer.split(/(?<=\.) (?=\p{Lu})/u)) {
      expect((phrase.match(/ : /g) ?? []).length, phrase).toBeLessThanOrEqual(1);
    }
    expect(r.answer.split(/\s+/).length).toBeLessThanOrEqual(80);
  });

  it("« Comment joindre » : le bouton de la page, jamais « réservez » ni « Écrivez à Axion-IA.com »", () => {
    const joindre = ficheDepuisMembre(membre(CAMILLE_V2)).contenu.faq.find(
      (q) => q.id === "faq-joindre",
    )!;
    expect(joindre.answer).toContain("« Écrire à Camille »");
    expect(joindre.answer).not.toMatch(/réservez|Écrivez à Axion-IA\.com/);
  });

  it("réponses = réponses de la personne ; secteurs « nom : phrase » ; question sans réponse retirée", () => {
    const r = ficheDepuisMembre(membre(CAMILLE_V2));
    const brut = CAMILLE_V2.categoryAnswers.categorie;
    expect(r.contenu.faq.filter((q) => q.origine !== "client")[0]!.answer).toBe(
      r.contenu.v2!.pourquoiAxion,
    );
    expect(r.contenu.faq.filter((q) => q.origine !== "client")[2]!.answer).toContain(
      `${brut["secteur_1_nom"]} : `,
    );
    const sans = ficheDepuisMembre(
      membre(CAMILLE_V2, ["chemin_ia", ...SECTEURS]),
    ).contenu.faq.filter((q) => q.origine !== "client");
    expect(sans.map((q) => q.id)).toEqual([
      "faq-pourquoi-axion",
      "faq-exemples",
      "faq-local-ville",
      "faq-local-region",
      "faq-joindre",
    ]);
  });

  it("fiche avec ville et région : une seule question par intention, aucune contradiction", () => {
    const { contenu } = ficheDepuisMembre(membre(CAMILLE_V2));
    const ids = contenu.faq.map((q) => q.id);
    expect(ids).toContain("faq-local-ville");
    expect(ids).toContain("faq-local-region");
    expect(ids).not.toContain("faq-client-contact");
    expect(ids).not.toContain("faq-client-automatiser");
    expect(ids).toContain("faq-client-role");
    expect(new Set(ids).size).toBe(ids.length);
    const qs = contenu.faq.map((q) => q.question.toLowerCase());
    expect(new Set(qs).size).toBe(qs.length);
    expect(JSON.stringify(contenu.faq)).not.toContain("Camille vous accompagne, puis forme");
  });

  it("les ancres des questions ne doublent aucun id de section de la page (id DOM unique)", () => {
    const ids = ficheDepuisMembre(membre(CAMILLE_V2)).contenu.faq.map((q) => q.id);
    for (const sec of ["presentation", "parcours", "secteurs", "chemin-ia", "faq"]) {
      expect(ids).not.toContain(sec);
    }
  });

  it("3 réponses + 2 questions localisées → FAQPage à 5 entrées, « Comment joindre » n'y est jamais", () => {
    const f = faqPage(graphe(membre(CAMILLE_V2), true));
    // 3 réponses de la personne + 2 questions localisées + 2 questions client (contact et automatiser sont
    // déjà portés par la question locale « Qui peut m'aider… à {ville} ? »).
    expect(f?.mainEntity).toHaveLength(7);
    expect(f!.mainEntity.map((e) => e.name)).not.toContain("Comment joindre Camille ?");
  });

  it("2 réponses : le FAQPage ne porte que les questions locales et client ; option « indexable » ignorée", () => {
    const f = faqPage(graphe(membre(CAMILLE_V2, ["chemin_ia"]), true));
    expect(f?.mainEntity.map((e) => e.name)).not.toContain(
      "Comment Camille est-elle venue à l'IA ?",
    );
    expect(f?.mainEntity.some((e) => e.name === "Que fait Camille pour moi ?")).toBe(true);
    expect(faqPage(graphe(membre(CAMILLE_V2), false))).toBeDefined();
  });

  it("H2 « Questions fréquentes sur {Prénom} » par défaut (aucun en-tête propre)", () => {
    const { contenu } = ficheDepuisMembre(membre(CAMILLE_V2));
    expect(contenu.entetes?.["faq"]).toBeUndefined();
  });
});
