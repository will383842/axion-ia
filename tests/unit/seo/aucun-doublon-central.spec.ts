// Contrôle CENTRAL des doublons (étude docs/seo/ANTI-DOUBLON-ETUDE.md).
//
// CLIQUET : les plafonds ci-dessous sont ceux MESURÉS le 2026-12-03 sur les sources statiques
// (fiches villes, contenus services, FAQ galerie). Ils ne peuvent que BAISSER : ne jamais
// relever une constante pour faire passer une PR, corriger le texte en double. Pas de base,
// pas de réseau : le test lit des modules de contenu et dure ~1 s.
//
// Les articles (Article.faqJson, bodyText) viennent de la base ; ils seront branchés par la
// PR du générateur d'articles, pas par ce test.
import { describe, expect, it } from "vitest";
import {
  analyserDoublons,
  normaliserTexte,
  PAGES_MAX_PAR_TEXTE,
  type BlocTexte,
} from "@/server/content-gen/dedup/registre-textes";
import { tousLesBlocsStatiques } from "@/server/content-gen/dedup/sources-blocs-statiques";

/**
 * Mesuré le 2026-12-03 sur main (41 fiches de villes) : 4 blocs de questions étaient repris sur
 * 2 pages (Dijon/Montpellier, Besançon/Nancy) ; ils ont été reformulés, le plafond est donc
 * revenu à 0. Il ne remonte jamais : corriger le texte en double, pas la constante.
 */
const CLIQUET = { tauxQuestions: 0, tauxParagraphes: 0, pagesRepeteesQuestions: 0 } as const;

const exemples = (r: ReturnType<typeof analyserDoublons>): string =>
  r.groupes
    .slice(0, 5)
    .map((g) => `  - [${g.type}] « ${g.exemple.slice(0, 90)} » sur ${g.pages.join(", ")}`)
    .join("\n");

describe("contrôle central des doublons — sources réelles", () => {
  const blocs = tousLesBlocsStatiques();

  it("la mesure porte bien sur des textes (la source n'est pas vide)", () => {
    const r = analyserDoublons(blocs);
    expect(r.questionsTotal).toBeGreaterThan(50);
    expect(r.paragraphesTotal).toBeGreaterThan(100);
  });

  it(`une question ou un paragraphe ne figure pas sur plus de ${PAGES_MAX_PAR_TEXTE} pages (cliquet)`, () => {
    const r = analyserDoublons(blocs);
    const message = `Doublons de texte entre pages : questions ${(r.tauxQuestions * 100).toFixed(1)} % (plafond ${CLIQUET.tauxQuestions * 100} %), paragraphes ${(r.tauxParagraphes * 100).toFixed(1)} % (plafond ${CLIQUET.tauxParagraphes * 100} %). Réécrivez le texte repris sur plusieurs pages ; ne relevez pas le plafond.\n${exemples(r)}`;
    expect(r.tauxQuestions, message).toBeLessThanOrEqual(CLIQUET.tauxQuestions);
    expect(r.tauxParagraphes, message).toBeLessThanOrEqual(CLIQUET.tauxParagraphes);
  });

  it("les questions de FAQ reprises sur deux pages n'augmentent pas (cliquet)", () => {
    const r = analyserDoublons(blocs, 1);
    expect(
      r.questionsEnExces,
      `Question de FAQ présente sur plusieurs pages (plafond ${CLIQUET.pagesRepeteesQuestions}) :\n${exemples(r)}`,
    ).toBeLessThanOrEqual(CLIQUET.pagesRepeteesQuestions);
  });
});

describe("registre-textes — le détecteur détecte", () => {
  const faq = (page: string, texte: string, jetons?: string[]): BlocTexte => ({
    page,
    type: "faq-question",
    texte,
    jetons,
  });

  it("normalise accents, casse, ponctuation et noms propres", () => {
    expect(normaliserTexte("Où trouver l'IA à Saint-Étienne ?", ["Saint-Étienne"])).toBe(
      "ou trouver l ia a jeton",
    );
  });

  it("signale une question reprise sur plus de 3 pages, villes différentes comprises", () => {
    const villes = ["Lyon", "Nice", "Lille", "Dijon"];
    const r = analyserDoublons(
      villes.map((v) =>
        faq(`ville/${v}`, `Quelles aides financent une formation IA à ${v} ?`, [v]),
      ),
    );
    expect(r.questionsEnExces).toBe(4);
    expect(r.tauxQuestions).toBe(1);
  });

  it("rapproche deux questions très proches (Jaccard ≥ 0,8) mais pas deux questions distinctes", () => {
    const proches = ["a", "b", "c", "d"].map((p, i) =>
      faq(
        `p/${p}`,
        i % 2
          ? "Comment financer une formation IA pour mon équipe de dix personnes ?"
          : "Comment financer une formation IA pour mon équipe de dix personnes",
      ),
    );
    expect(analyserDoublons(proches).questionsEnExces).toBe(4);
    const distinctes = [
      "Combien coûte un chatbot ?",
      "Quel délai pour un audit ?",
      "Qui peut se former ?",
      "Où se déroule la session ?",
    ].map((q, i) => faq(`p/${i}`, q));
    expect(analyserDoublons(distinctes).questionsEnExces).toBe(0);
  });

  it("ignore les paragraphes de moins de 25 mots et signale ceux qui les atteignent", () => {
    const court = "mot ".repeat(24).trim();
    const long = "mot ".repeat(25).trim();
    const sur = (t: string): BlocTexte[] =>
      [1, 2, 3, 4].map((i) => ({ page: `p/${i}`, type: "paragraphe", texte: t }));
    expect(analyserDoublons(sur(court)).paragraphesTotal).toBe(0);
    expect(analyserDoublons(sur(long)).paragraphesEnExces).toBe(4);
  });
});
