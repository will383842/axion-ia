// Minimums de saisie de « Ma page web » v2 : une seule source (`MINIMUMS_MA_PAGE_V2`), lue par le schéma serveur ET par l'écran.
import { describe, expect, it } from "vitest";

import { TEXTES_MA_PAGE_V2 as T } from "./textes-v2";
import {
  MINIMUMS_MA_PAGE_V2,
  QUESTIONS_APPORTEUR_V2,
  QUESTIONS_COMMUNES_APPORTEUR_V2,
  schemaReponse,
} from "@/lib/equipe/donnees/questionnaires";

const reponse = (
  surcharges: { commun?: object; categorie?: object } = {},
  presentation = "p".repeat(40),
) => ({
  commun: {
    prenom: "Camille",
    presenteeComme: "collaboratrice",
    lieu: "Lyon",
    intitule: "Je fais connaître Axion-IA.com aux dirigeants du Rhône.",
    presentation,
    ...surcharges.commun,
  },
  categorie: {
    etape_1_periode: "2009 – 2024",
    etape_1_texte: "e".repeat(10),
    secteur_1_nom: "Artisanat du bâtiment",
    secteur_1_phrase: "Je connais leurs journées.",
    chemin_ia: "c".repeat(30),
    pourquoi_axion: "w".repeat(20),
    ...surcharges.categorie,
  },
  consentements: { publication: true, photo: true, linkedin: false },
});

const ok = (r: ReturnType<typeof reponse>) => schemaReponse("apporteur", "v2").safeParse(r).success;
const parId = (id: string) =>
  [...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2].find((q) => q.id === id)!;

describe("minimums de « Ma page » : un seul endroit", () => {
  it("valeurs : 40, 30, 20, 10", () => {
    expect(MINIMUMS_MA_PAGE_V2).toEqual({
      presentation: 40,
      chemin_ia: 30,
      pourquoi_axion: 20,
      parcours: 10,
    });
  });

  it.each([
    ["presentation", "commun", 40, "presentation", "presentation"],
    ["chemin_ia", "categorie", 30, "chemin_ia", "chemin_ia"],
    ["pourquoi_axion", "categorie", 20, "pourquoi_axion", "pourquoi_axion"],
    ["etape_1_texte", "categorie", 10, "parcours", "etape_courte"],
  ] as const)(
    "%s : minimum accepté, un caractère de moins refusé ; écran et serveur d'accord",
    (id, zone, min, cle, code) => {
      expect(ok(reponse({ [zone]: { [id]: "x".repeat(min) } }))).toBe(true);
      expect(ok(reponse({ [zone]: { [id]: "x".repeat(min - 1) } }))).toBe(false);
      expect(parId(id).min).toBe(MINIMUMS_MA_PAGE_V2[cle]);
      expect(T.erreurs[code]).toContain(`au moins ${min} caractères`);
    },
  );

  it("aucun libellé ni aide ne répète un ancien minimum", () => {
    const textes = JSON.stringify([...QUESTIONS_COMMUNES_APPORTEUR_V2, ...QUESTIONS_APPORTEUR_V2]);
    expect(textes).not.toMatch(/\d+ caractères|300 à 800/);
  });

  it("une réponse enregistrée avec les anciennes longueurs reste valable", () => {
    expect(
      ok(
        reponse(
          { categorie: { chemin_ia: "c".repeat(600), pourquoi_axion: "w".repeat(600) } },
          "p".repeat(800),
        ),
      ),
    ).toBe(true);
  });
});
