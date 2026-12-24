import { describe, expect, it } from "vitest";
import * as bornes from "../bornes";
import { MINIMUMS_MA_PAGE_V2 } from "@/lib/equipe/donnees/questionnaires";
import { phraseDeRaison } from "../libelles";
import { constatsDeMesures, decouperPhrases, mesurerPage, type EntreeMesures } from "../mesures";

const mots = (n: number, mot = "mot") => Array.from({ length: n }, () => mot).join(" ");

function entree(sur: Partial<EntreeMesures & { reponseCourte: string }> = {}) {
  return {
    sections: { presentation: `${mots(10)}. ${mots(10)}.`.padEnd(320, " ") },
    titre: "Camille, collaboratrice Axion-IA.com à Lyon",
    meta: "Camille, du réseau Axion-IA.com à Lyon.",
    h1: "Camille, collaboratrice Axion-IA.com à Lyon",
    titres: [
      { niveau: 1, texte: "Camille, collaboratrice Axion-IA.com à Lyon" },
      { niveau: 2, texte: "Qui est Camille ?" },
    ],
    reponsesFaq: [mots(30)],
    ...sur,
  };
}

const codes = (e: ReturnType<typeof entree>) => constatsDeMesures(e).map((c) => c.code);

describe("mesures de la page", () => {
  it("une page propre n'a aucun constat", () => {
    expect(codes(entree())).toEqual([]);
  });

  it("6a · un paragraphe de 41 mots ⇒ seo_paragraphe_long ; 40 mots ⇒ rien", () => {
    const long = entree({ sections: { presentation: `${mots(41)}.`.padEnd(320, " ") } });
    const c = constatsDeMesures(long).filter((x) => x.code === "seo_paragraphe_long");
    expect(c).toEqual([{ code: "seo_paragraphe_long", section: "presentation" }]);
    // 40 mots, répartis en phrases courtes
    const ok = entree({
      sections: { presentation: `${mots(20)}. ${mots(20)}.`.padEnd(320, " ") },
    });
    expect(codes(ok)).not.toContain("seo_paragraphe_long");
  });

  it("6b · une phrase de 26 mots ⇒ seo_phrase_longue ; 25 mots ⇒ rien", () => {
    const long = entree({
      sections: { presentation: `${mots(26)}. ${mots(5)}.`.padEnd(320, " ") },
    });
    expect(codes(long)).toContain("seo_phrase_longue");
    const ok = entree({ sections: { presentation: `${mots(25)}. ${mots(5)}.`.padEnd(320, " ") } });
    expect(codes(ok)).not.toContain("seo_phrase_longue");
  });

  it("deux paragraphes courts séparés par une ligne vide ne dépassent pas 40 mots", () => {
    const e = entree({
      sections: { presentation: `${mots(30)}.\n\n${mots(30)}.`.padEnd(320, " ") },
    });
    expect(codes(e)).not.toContain("seo_paragraphe_long");
  });

  it("titre à 61 caractères, méta à 156, deux H1, saut de niveau, H6 : un code chacun", () => {
    expect(codes(entree({ titre: "t".repeat(61) }))).toContain("seo_titre_long");
    expect(codes(entree({ titre: "t".repeat(60) }))).not.toContain("seo_titre_long");
    expect(codes(entree({ meta: "m".repeat(156) }))).toContain("seo_meta_longue");
    expect(codes(entree({ meta: "m".repeat(155) }))).not.toContain("seo_meta_longue");
    const deuxH1 = entree({
      titres: [
        { niveau: 1, texte: "Camille, collaboratrice Axion-IA.com à Lyon" },
        { niveau: 1, texte: "Autre" },
      ],
    });
    expect(codes(deuxH1)).toContain("seo_h1");
    const saut = entree({
      titres: [
        { niveau: 1, texte: "Camille, collaboratrice Axion-IA.com à Lyon" },
        { niveau: 3, texte: "Trop bas" },
      ],
    });
    expect(codes(saut)).toContain("seo_saut_hn");
    const h5 = entree({
      titres: [
        ...entree().titres,
        { niveau: 3, texte: "a" },
        { niveau: 4, texte: "b" },
        { niveau: 5, texte: "c" },
      ],
    });
    // H4 et H5 bien emboîtés sont autorisés ; H6 est interdit.
    expect(codes(h5)).not.toContain("seo_saut_hn");
    const h6 = entree({
      titres: [
        ...entree().titres,
        { niveau: 3, texte: "a" },
        { niveau: 4, texte: "b" },
        { niveau: 5, texte: "c" },
        { niveau: 6, texte: "d" },
      ],
    });
    expect(codes(h6)).toContain("seo_saut_hn");
  });

  it("H1 différent du titre de la fiche ⇒ seo_h1", () => {
    expect(codes(entree({ h1: "Autre titre" }))).toContain("seo_h1");
  });

  it("présentation de moins de 40 caractères ⇒ seo_section_maigre", () => {
    expect(codes(entree({ sections: { presentation: "Courte présentation." } }))).toContain(
      "seo_section_maigre",
    );
  });

  it("AU25 · une page courte mais acceptée par « Ma page » n'est pas « trop courte »", () => {
    const m = MINIMUMS_MA_PAGE_V2;
    const c = codes(
      entree({
        sections: { presentation: "p".repeat(m.presentation) },
        reponsesFaq: ["c".repeat(m.chemin_ia), "w".repeat(m.pourquoi_axion)],
      }),
    );
    expect(c).not.toContain("seo_section_maigre");
    expect(c).not.toContain("geo_reponse_faq_courte");
    expect(phraseDeRaison("seo_section_maigre", "Présentation")).toContain(
      `moins de ${m.presentation} caractères`,
    );
    expect(phraseDeRaison("geo_reponse_faq_courte", "Présentation")).toContain(
      `moins de ${m.pourquoi_axion} caractères`,
    );
  });

  it("réponse courte hors 40-60 mots ; réponses de FAQ hors 15-80 mots", () => {
    expect(codes(entree({ reponseCourte: mots(39) }))).toContain("geo_reponse_courte");
    expect(codes(entree({ reponseCourte: mots(61) }))).toContain("geo_reponse_courte");
    expect(codes(entree({ reponseCourte: mots(50) }))).not.toContain("geo_reponse_courte");
    expect(codes(entree({ reponsesFaq: [mots(81)] }))).toContain("geo_reponse_faq_longue");
    expect(codes(entree({ reponsesFaq: ["x".repeat(19)] }))).toContain("geo_reponse_faq_courte");
  });

  it("mesurerPage compte les mots de la personne", () => {
    const m = mesurerPage({ ...entree(), sections: { a: mots(3), b: mots(4) } });
    expect(m.motsPersonne).toBe(7);
    expect(m.nombreH1).toBe(1);
  });

  it("le découpage en phrases garde les abréviations de fin de ligne simples", () => {
    expect(decouperPhrases("Une phrase. Une autre ! Et une troisième ?")).toHaveLength(3);
  });

  it("les bornes de l'examen sont figées", () => {
    expect({
      REPRISES_MAX: bornes.REPRISES_MAX,
      SECTIONS_PAR_REPRISE_MAX: bornes.SECTIONS_PAR_REPRISE_MAX,
      CODES_PAR_SECTION_MAX: bornes.CODES_PAR_SECTION_MAX,
      DUREE_EXAMEN_MAX_MIN: bornes.DUREE_EXAMEN_MAX_MIN,
      EXAMEN_PERIME_APRES_MIN: bornes.EXAMEN_PERIME_APRES_MIN,
      EXAMENS_AUTO_PAR_FICHE_ET_MOIS: bornes.EXAMENS_AUTO_PAR_FICHE_ET_MOIS,
    }).toEqual({
      REPRISES_MAX: 2,
      SECTIONS_PAR_REPRISE_MAX: 4,
      CODES_PAR_SECTION_MAX: 3,
      DUREE_EXAMEN_MAX_MIN: 10,
      EXAMEN_PERIME_APRES_MIN: 15,
      EXAMENS_AUTO_PAR_FICHE_ET_MOIS: 2,
    });
  });
});
