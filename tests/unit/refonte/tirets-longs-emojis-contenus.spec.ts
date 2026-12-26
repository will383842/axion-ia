/**
 * Charte Axion-IA.com : ni tiret long ni émoji dans les textes visibles.
 * Contenus exportés des pages stack-ia, observatoire, transparence, presse et carrières, lus chaîne par chaîne.
 */
import { describe, expect, it } from "vitest";

import * as carrieres from "@/app/[locale]/carrieres/_v2027/contenu-2027";
import * as observatoire from "@/app/[locale]/observatoire-ia/_v2027/contenu-2027";
import * as presse from "@/app/[locale]/presse/_v2027/contenu-2027";
import * as stackIa from "@/app/[locale]/stack-ia/_v2027/contenu-2027";
import { EMPLOYER_BRAND } from "@/content/careers/employer-brand";
import { STUDY_ATTRIBUTION } from "@/content/observatoire/study";
import { STACK_CATEGORIES, STACK_FAQS, STACK_TOOLS } from "@/content/stack-ia";
import { textesPagesIa } from "@/content/visio-annonce-textes";

/** Tiret long ou émoji (« © », « ® » et « ™ » sont des signes de texte, pas des émojis). */
const INTERDIT = /—|(?![©®™])\p{Extended_Pictographic}|\p{Regional_Indicator}|\uFE0F/u;

/**
 * Hors textes de page :
 * - `icon` des cartes de la marque employeur : pictogramme de l'ancienne page, absent de la page 2027 ;
 * - `objet` de la page presse : objet de l'e-mail prérempli (`mailto:`), jamais affiché sur la page.
 */
const CLES_HORS_TEXTE: Record<string, readonly string[]> = {
  "marque employeur": ["icon"],
  presse: ["objet"],
};

function chaines(valeur: unknown, ignorees: readonly string[], chemin = ""): [string, string][] {
  if (typeof valeur === "string") return [[chemin, valeur]];
  if (valeur === null || typeof valeur !== "object") return [];
  return Object.entries(valeur).flatMap(([cle, v]) =>
    ignorees.includes(cle) ? [] : chaines(v, ignorees, `${chemin}/${cle}`),
  );
}

describe("ni tiret long ni émoji dans les contenus 2027", () => {
  it.each([
    ["stack-ia", { ...stackIa }],
    // Version française seule : la version anglaise n'est pas servie (301 vers le français).
    [
      "stack-ia, catalogue",
      [...STACK_CATEGORIES, ...STACK_TOOLS, ...STACK_FAQS].map((element) => element.fr),
    ],
    ["observatoire", { ...observatoire, STUDY_ATTRIBUTION }],
    ["transparence, avant l'annonce visio", textesPagesIa("fr", false)],
    ["transparence, après l'annonce visio", textesPagesIa("fr", true)],
    ["presse", { ...presse }],
    ["carrières", { ...carrieres }],
    ["marque employeur", EMPLOYER_BRAND],
  ])("%s", (nom, contenu) => {
    const textes = chaines(contenu, CLES_HORS_TEXTE[nom] ?? []);
    expect(textes.length).toBeGreaterThan(5);
    expect(textes.filter(([, t]) => INTERDIT.test(t))).toEqual([]);
  });

  it("le motif reconnaît bien ce qu'il interdit", () => {
    for (const t of ["a — b", "Bravo 🚀", "✉️ Réponse", "🇫🇷"]) expect(t).toMatch(INTERDIT);
    expect("© Axion-IA.com, axion-ia.com").not.toMatch(INTERDIT);
  });
});
