// Minimums de saisie de « Ma page web » v2 : une seule source (`MINIMUMS_MA_PAGE_V2`), lue par le schéma serveur ET par le formulaire.
import { describe, expect, it } from "vitest";
import {
  CHOIX_FERMES_V2,
  MINIMUMS_MA_PAGE_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  schemaReponse,
} from "../questionnaires";

const reponse = (surcharges: {
  commun?: Record<string, unknown>;
  categorie?: Record<string, unknown>;
}) => ({
  commun: {
    prenom: "Camille",
    presenteeComme: "collaboratrice",
    lieu: "Lyon",
    intitule: "Je fais connaître Axion-IA.com aux dirigeants du Rhône.",
    presentation: "p".repeat(MINIMUMS_MA_PAGE_V2.presentation),
    ...surcharges.commun,
  },
  categorie: {
    etape_1_periode: "2009 – 2024",
    etape_1_texte: "e".repeat(MINIMUMS_MA_PAGE_V2.parcours),
    secteur_1_nom: "Artisanat du bâtiment",
    secteur_1_phrase: "Je connais leurs journées.",
    chemin_ia: "c".repeat(MINIMUMS_MA_PAGE_V2.chemin_ia),
    pourquoi_axion: "w".repeat(MINIMUMS_MA_PAGE_V2.pourquoi_axion),
    ...surcharges.categorie,
  },
  consentements: { publication: true, photo: true, linkedin: false },
});

const ok = (r: ReturnType<typeof reponse>) => schemaReponse("apporteur", "v2").safeParse(r).success;
const parId = (id: string) =>
  [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find((q) => q.id === id)!;

describe("minimums abaissés : un seul endroit", () => {
  it("valeurs : 40, 30, 20, 10", () => {
    expect(MINIMUMS_MA_PAGE_V2).toEqual({
      presentation: 40,
      chemin_ia: 30,
      pourquoi_axion: 20,
      parcours: 10,
    });
  });

  it("le compteur du formulaire (`q.min`) lit la même valeur que le schéma Zod", () => {
    expect(parId("presentation").min).toBe(MINIMUMS_MA_PAGE_V2.presentation);
    expect(parId("chemin_ia").min).toBe(MINIMUMS_MA_PAGE_V2.chemin_ia);
    expect(parId("pourquoi_axion").min).toBe(MINIMUMS_MA_PAGE_V2.pourquoi_axion);
    expect(parId("etape_1_texte").min).toBe(MINIMUMS_MA_PAGE_V2.parcours);
  });

  it.each([
    ["presentation", "commun", 40],
    ["chemin_ia", "categorie", 30],
    ["pourquoi_axion", "categorie", 20],
    ["etape_1_texte", "categorie", 10],
  ] as const)("%s : le minimum passe, un caractère de moins est refusé", (id, zone, min) => {
    expect(ok(reponse({ [zone]: { [id]: "x".repeat(min) } }))).toBe(true);
    expect(ok(reponse({ [zone]: { [id]: "x".repeat(min - 1) } }))).toBe(false);
  });
});

describe("réponses à cliquer : listes fermées et facultatives", () => {
  it("trois listes, 8 choix au plus chacune", () => {
    expect(Object.keys(CHOIX_FERMES_V2).sort()).toEqual([
      "facon_travailler",
      "qualites",
      "types_entreprises",
    ]);
    for (const l of Object.values(CHOIX_FERMES_V2)) expect(l.length).toBeLessThanOrEqual(8);
  });

  it("facultatives : rien de coché reste valable ; un brouillon sans ces clés aussi", () => {
    expect(ok(reponse({}))).toBe(true);
    for (const id of Object.keys(CHOIX_FERMES_V2)) {
      expect(parId(id).obligatoire).toBe(false);
      expect(ok(reponse({ categorie: { [id]: "" } }))).toBe(true);
    }
  });

  it("des choix de la liste passent, une valeur hors liste est refusée", () => {
    const [a, b] = CHOIX_FERMES_V2["qualites"]!;
    expect(ok(reponse({ categorie: { qualites: `${a} ; ${b}` } }))).toBe(true);
    expect(ok(reponse({ categorie: { qualites: "Génial en tout" } }))).toBe(false);
    expect(ok(reponse({ categorie: { qualites: `${a} ; <b>x</b>` } }))).toBe(false);
  });

  it("aucune de ces questions n'alimente une section de la page publique", () => {
    for (const id of Object.keys(CHOIX_FERMES_V2)) expect(parId(id).section).toBeUndefined();
  });
});
