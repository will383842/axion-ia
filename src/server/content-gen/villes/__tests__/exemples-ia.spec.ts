/**
 * Exemples concrets d'usage de l'IA par ville : couverture du lot pilote,
 * longueur et forme attendues, vocabulaire interdit, formulations distinctes
 * et propagation jusqu'au verdict de la porte de qualité.
 */
import { describe, expect, it } from "vitest";

import { VILLES } from "@/content/villes";
import { EXEMPLES_IA_VILLES } from "@/content/villes/exemples-ia";
import { similariteEntreVilles } from "@/server/content-gen/generators/anti-duplicate-check";
import { SEUIL_SIMILARITE_VILLES } from "@/server/content-gen/villes/porte-qualite-ville";
import { rapportVilles } from "@/server/content-gen/villes/verdicts-villes";

const SLUGS = [
  "paris",
  "marseille",
  "lyon",
  "toulouse",
  "nice",
  "nantes",
  "montpellier",
  "strasbourg",
  "bordeaux",
  "lille",
  "rennes",
  "toulon",
  "reims",
  "saint-etienne",
  "le-havre",
  "villeurbanne",
  "dijon",
  "angers",
  "nimes",
  "aix-en-provence",
  "saint-denis",
  "clermont-ferrand",
  "le-mans",
  "brest",
  "tours",
  "amiens",
  "annecy",
  "limoges",
  "metz",
  "perpignan",
  "boulogne-billancourt",
  "besancon",
  "rouen",
  "orleans",
  "montreuil",
  "caen",
  "argenteuil",
  "mulhouse",
  "nancy",
] as const;

const MOTS_INTERDITS: ReadonlyArray<RegExp> = [
  /grenoble/i,
  /gain garanti/i,
  /€/u,
  /\beuros?\b/i,
  /\bEUR\b/iu,
  /\bROI\b/,
  /consultants viennent/i,
  /déplacements?/i,
  /\bprix\b/i,
  /\bfrais\b/i,
  /nos\s+équipes/i,
  /nos\s+bureaux/i,
];

/** La fiche impose 30 à 60 mots et 1 à 2 phrases par exemple. */
const MOTS_MIN = 30;
const MOTS_MAX = 60;

const nbMots = (t: string): number => t.trim().split(/\s+/).filter(Boolean).length;

/** Phrase, ponctuation finale incluse. */
const phrases = (t: string): string[] =>
  t
    .split(/(?<=[.!?])\s+/u)
    .map((p) => p.trim())
    .filter(Boolean);

/** Première phrase, ponctuation finale incluse s'il y en a une. */
const premierePhrase = (t: string): string => (t.match(/^[^.!?]*[.!?]/) ?? [t])[0]!.trim();

describe("exemples d'usage de l'IA par ville", () => {
  it("couvre les 39 slugs du lot pilote", () => {
    expect(Object.keys(EXEMPLES_IA_VILLES).sort()).toEqual([...SLUGS].sort());
  });

  it("chaque slug existe dans le catalogue des villes", () => {
    const connus = new Set(VILLES.map((v) => v.slug));
    for (const slug of SLUGS) expect(connus.has(slug), slug).toBe(true);
  });

  it("chaque exemple fait au moins 12 mots (minimum de la porte)", () => {
    for (const slug of SLUGS) {
      const texte = EXEMPLES_IA_VILLES[slug];
      expect(texte, slug).toBeDefined();
      expect(nbMots(texte!), `${slug} : ${nbMots(texte!)} mots`).toBeGreaterThanOrEqual(12);
    }
  });

  it("chaque exemple respecte la plage de 30 à 60 mots", () => {
    for (const slug of SLUGS) {
      const n = nbMots(EXEMPLES_IA_VILLES[slug]!);
      expect(n, `${slug} : ${n} mots`).toBeGreaterThanOrEqual(MOTS_MIN);
      expect(n, `${slug} : ${n} mots`).toBeLessThanOrEqual(MOTS_MAX);
    }
  });

  it("chaque exemple fait 1 ou 2 phrases", () => {
    for (const slug of SLUGS) {
      const n = phrases(EXEMPLES_IA_VILLES[slug]!).length;
      expect(n, `${slug} : ${n} phrases`).toBeGreaterThanOrEqual(1);
      expect(n, `${slug} : ${n} phrases`).toBeLessThanOrEqual(2);
    }
  });

  it("aucun mot interdit", () => {
    for (const slug of SLUGS) {
      const texte = EXEMPLES_IA_VILLES[slug]!;
      for (const motif of MOTS_INTERDITS) {
        expect(motif.test(texte), `${slug} : ${String(motif)}`).toBe(false);
      }
    }
  });

  it("deux exemples n'ont pas la même première phrase", () => {
    const premieres = SLUGS.map((slug) => premierePhrase(EXEMPLES_IA_VILLES[slug]!));
    expect(new Set(premieres).size).toBe(premieres.length);
  });

  it("aucune phrase entière n'est réutilisée d'un exemple à l'autre", () => {
    const vues = new Map<string, string>();
    for (const slug of SLUGS) {
      for (const phrase of phrases(EXEMPLES_IA_VILLES[slug]!)) {
        const cle = phrase.toLowerCase().replace(/\s+/g, " ");
        expect(vues.has(cle), `${slug} reprend une phrase de ${vues.get(cle)}`).toBe(false);
        vues.set(cle, slug);
      }
    }
  });

  it("deux exemples ne sont pas quasi identiques (5-grammes)", () => {
    for (let i = 0; i < SLUGS.length; i++) {
      for (let j = i + 1; j < SLUGS.length; j++) {
        const s = similariteEntreVilles(
          { nom: "", texte: EXEMPLES_IA_VILLES[SLUGS[i]!]! },
          { nom: "", texte: EXEMPLES_IA_VILLES[SLUGS[j]!]! },
        );
        expect(s, `${SLUGS[i]} / ${SLUGS[j]} : ${s.toFixed(2)}`).toBeLessThanOrEqual(
          SEUIL_SIMILARITE_VILLES,
        );
      }
    }
  });

  it("propage l'exemple jusqu'au verdict de la porte de qualité", () => {
    const pilotes = new Set(["paris", "lille", "marseille", "lyon"]);
    const lignes = rapportVilles().filter((l) => pilotes.has(l.slug));
    expect(lignes).toHaveLength(pilotes.size);
    for (const ligne of lignes) {
      const raisons = ligne.raisons.join(" ");
      expect(raisons, ligne.slug).not.toMatch(/exemple concret d'usage de l'IA absent/);
      expect(raisons, ligne.slug).not.toMatch(/exemple d'usage de l'IA trop court/);
    }
  }, 120_000);
});
