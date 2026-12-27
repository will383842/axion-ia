/**
 * Charte Axion-IA.com : ni tiret long ni émoji dans les textes visibles.
 * Contenus exportés des pages stack-ia, observatoire, transparence, presse et carrières, lus chaîne par chaîne.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import * as carrieres from "@/app/[locale]/carrieres/_v2027/contenu-2027";
import * as observatoire from "@/app/[locale]/observatoire-ia/_v2027/contenu-2027";
import * as presse from "@/app/[locale]/presse/_v2027/contenu-2027";
import * as stackIa from "@/app/[locale]/stack-ia/_v2027/contenu-2027";
import { EMPLOYER_BRAND } from "@/content/careers/employer-brand";
import { STUDY_ATTRIBUTION } from "@/content/observatoire/study";
import { STACK_CATEGORIES, STACK_FAQS, STACK_TOOLS } from "@/content/stack-ia";
import { STACK_TOOL_DETAILS } from "@/content/stack-ia-details";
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

  // Relevé charte du 26/12/2026 : textes écrits dans le code, lus hors commentaires.
  it.each([
    "src/content/livres.ts",
    "src/app/[locale]/appel/_v2027/jeton.tsx",
    "src/app/[locale]/appel/reserver/actions.ts",
    "src/app/[locale]/centre-aide/_v2027/contenu-2027.ts",
    "src/app/[locale]/espace-formateur/_v2027/AFaire.tsx",
    "src/app/[locale]/espace-formateur/mission/[token]/_v2027/Mission.tsx",
    "src/app/[locale]/espace-formateur/remuneration/_v2027/Honoraires.tsx",
    "src/app/[locale]/espace-formateur/sessions/[id]/_v2027/Formation.tsx",
    "src/app/[locale]/interventions/dirigeant-vision-strategique/_v2027/contenu-2027.ts",
    "src/app/[locale]/interventions/dirigeants/_v2027/contenu-2027.ts",
    "src/components/booking/CalendlySlotPicker.tsx",
    "src/components/espace-formateur/EcheancesFormateur.tsx",
    "src/components/forms/commercial-application/ui.tsx",
    "src/components/reviews/ChampsAvisClient.tsx",
    "src/components/reviews/ReviewQrCta.tsx",
  ])("%s", (fichier) => {
    const code = readFileSync(resolve(__dirname, "../../..", fichier), "utf8")
      .replace(/\/\*[\s\S]*?\*\//g, "")
      .replace(/(^|\s)\/\/.*$/gm, "$1");
    expect(code.length).toBeGreaterThan(200);
    expect(code.split("\n").filter((ligne) => INTERDIT.test(ligne))).toEqual([]);
  });

  // Tiret seul : la flèche « ↔ » d'une fiche est un signe de texte.
  it("stack-ia, fiches d'outil (français)", () => {
    const textes = chaines(
      STACK_TOOL_DETAILS.map((fiche) => fiche.fr),
      [],
    );
    expect(textes.length).toBeGreaterThan(5);
    expect(textes.filter(([, t]) => t.includes("—"))).toEqual([]);
  });

  it("le motif reconnaît bien ce qu'il interdit", () => {
    for (const t of ["a — b", "Bravo 🚀", "✉️ Réponse", "🇫🇷"]) expect(t).toMatch(INTERDIT);
    expect("© Axion-IA.com, axion-ia.com").not.toMatch(INTERDIT);
  });
});
