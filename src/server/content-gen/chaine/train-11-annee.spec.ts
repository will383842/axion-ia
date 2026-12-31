/**
 * Train 11, lot 3 : quand une remarque vise une phrase, l'éditeur peut en retirer une année (jamais
 * celle d'un nom de norme), sans ajouter aucun nombre. Textes inventés.
 */
import { describe, expect, it } from "vitest";
import { fusionnerEdition, type EntreeFusion } from "./roles/fusion-edition";
import type { ArticleRedige } from "./roles/redacteur";
import essai from "./__fixtures__/essai-10-c575.json";

const ENTREE = {
  brief: essai.brief,
  structure: essai.structure,
  faits: essai.faits,
  maintenant: new Date(essai.maintenant),
} as unknown as EntreeFusion;

const VISEE = "En 2026, le relevé des temps reste tenu par 45 ateliers de la région.";
const SANS_ANNEE = "Le relevé des temps reste tenu par 45 ateliers de la région.";
const AUTRE = "La règle publiée en 2024 demande un relevé écrit.";
const NORME = "La norme ISO 9001:2026 demande un relevé écrit des temps.";

const article = (...p: string[]): ArticleRedige => ({
  directAnswer: "Une réponse courte et simple.",
  bodyHtml: `<h2>Le relevé des temps</h2>${p.map((x) => `<p>${x}</p>`).join("")}`,
  faq: [],
  h1DansSortieBrute: false,
});
const nuance = (affirmation: string) => ({
  section: 0,
  probleme: `affirmation à nuancer « ${affirmation} »`,
  attendu: "à nuancer",
  verification: { affirmation, motif: "a_nuancer" },
});
const corps = (avant: string[], apres: string[], vise = VISEE) =>
  fusionnerEdition(article(...avant), article(...apres), {
    ...ENTREE,
    nuances: [nuance(vise)],
  }).article.bodyHtml;

describe("lot 3 : retirer l'année d'une phrase visée", () => {
  it("admis", () => {
    expect(corps([VISEE, AUTRE], [SANS_ANNEE, AUTRE])).toContain(`<p>${SANS_ANNEE}</p>`);
  });

  it.each([
    ["année retirée ailleurs", [VISEE, AUTRE], [VISEE, AUTRE.replace(" en 2024", "")]],
    ["nombre ajouté", [VISEE, AUTRE], [`${SANS_ANNEE} Comptez 12 jours.`, AUTRE]],
    ["année remplacée", [VISEE, AUTRE], [VISEE.replace("2026", "2025"), AUTRE]],
    ["année retirée et nombre changé", [VISEE, AUTRE], [SANS_ANNEE.replace("45", "46"), AUTRE]],
  ])("refusé : %s", (_nom, avant, apres) => {
    expect(corps(avant, apres)).toBe(article(...avant).bodyHtml);
  });

  it("refusé : l'année d'un nom de norme", () => {
    const sans = NORME.replace(":2026", "");
    expect(corps([NORME], [sans], NORME)).toBe(article(NORME).bodyHtml);
  });

  it("refusé : sans remarque sur la phrase", () => {
    expect(corps([VISEE, AUTRE], [SANS_ANNEE, AUTRE], AUTRE)).toBe(article(VISEE, AUTRE).bodyHtml);
  });
});

describe("relecture : une quantité n'est pas une année, une comparaison garde ses années", () => {
  const QUANTITE = "En 2026, le catalogue compte 2000 références.";
  const COMPARAISON = "La part passe de 12 % en 2022 à 18 % en 2024.";

  it.each([
    ["« 2000 références »", QUANTITE, "En 2026, le catalogue compte des références."],
    ["les deux années", COMPARAISON, "La part passe de 12 % à 18 %."],
    ["une des deux années", COMPARAISON, "La part passe de 12 % à 18 % en 2024."],
  ])("refusé : %s", (_nom, avant, apres) => {
    expect(corps([avant], [apres], avant)).toBe(article(avant).bodyHtml);
  });

  it("admis : l'année part, la quantité reste", () => {
    const sans = "Le catalogue compte 2000 références.";
    expect(corps([QUANTITE], [sans], QUANTITE)).toContain(`<p>${sans}</p>`);
  });
});
