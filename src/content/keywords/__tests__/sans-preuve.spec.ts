/**
 * Listes de mots-clés : aucun chiffre de gain sans source, aucun délai promis, aucun client ni
 * étude de cas inventés, aucun prix (Guide de conviction v2). Les mots-clés et les adresses ne
 * sont pas concernés : ce sont des requêtes et des routes, pas des affirmations.
 */
import { describe, expect, it } from "vitest";

// Tous les exports de tous les fichiers : `master` dédoublonne, certaines listes n'y sont pas.
const MODULES = import.meta.glob<Record<string, unknown>>(["../*.ts", "!../*.test.ts"], {
  eager: true,
});

const EXCLUS = new Set(["keyword", "urlCible", "canonicalParent"]);

const INTERDITS: ReadonlyArray<readonly [string, RegExp]> = [
  // « 34 % » reste : chiffre public daté et attribué (Bpifrance).
  [
    "pourcentage de gain sans source",
    /^(?![^]*\(Bpifrance)[^]*(?<!\d)(?!100 ?%)\d+(?:[.,]\d+)? ?%/u,
  ],
  ["montant en euros", /\d[\d  ]*(?:€|EUR\b|k€|euros)/u],
  [
    "délai en heures ou en jours ouvrés",
    /(?:sous|devis en|livr\p{L}+ en) \d+ ?(?:h\b|heures|jours)|\b(?:24|48|72) ?h\b/iu,
  ],
  ["temps gagné chiffré", /\d+ ?(?:h|heures?|jours?) ?(?:\/|par )(?:semaine|sem|jour|mois)/iu],
  ["temps gagné chiffré (verbe)", /\d+ ?(?:h|heures?|jours?) (?:récupér|économis|gagn|libér)/iu],
  ["multiplicateur", /(?<![\p{L}\d-])[×x] ?\d\b(?! ?jour)|\b\d ?×(?! ?[\dA-Z])|divisée?s? par \d/u],
  ["échéance chiffrée", /(?:sous|en|dès) \d+ ?(?:-\d+ )?semaines?\b|J\+\d/iu],
  [
    "client, témoignage ou étude de cas non prouvés",
    /nos clients|nos participants|études? de cas|témoignage|verbatims|retours? d.expérience/iu,
  ],
  [
    "donnée maison invérifiable",
    /données (?:terrain )?(?:réelles )?Axion|notre benchmark|selon nos|cas réels Axion|résultats (?:prouvés|mesurés)/iu,
  ],
  [
    "promesse",
    /\bprouvée?s?\b|(?<!sans niveau )garanti(?:e|es|s)?\b|\bROI (?:positif|médian|moyen)\b/iu,
  ],
  [
    "références ou notoriété non prouvées",
    /intervient (?:en|dans les) grandes écoles|ayant accueilli Axion|noue des partenariats|(?:cabinet|agence|expert|acteur)s?[^.]{0,20}(?<!-)\breconnue?s?\b|\breconnue?s? comme|reconnus? pour|(?<!LLM )de référence/iu,
  ],
  ["vocabulaire interdit", /diagnostic IA|abonnement|250 personnes/iu],
];

function textes(valeur: unknown, chemin: string, sortie: [string, string][]): void {
  if (typeof valeur === "string") sortie.push([chemin, valeur]);
  else if (valeur && typeof valeur === "object")
    for (const [cle, v] of Object.entries(valeur))
      if (!EXCLUS.has(cle)) textes(v, `${chemin}.${cle}`, sortie);
}

describe("mots-clés — textes sans preuve", () => {
  const tous: [string, string][] = [];
  for (const [fichier, mod] of Object.entries(MODULES))
    for (const [nom, valeur] of Object.entries(mod)) textes(valeur, `${fichier} ${nom}`, tous);

  it.each(INTERDITS)("aucun : %s", (_nom, motif) => {
    expect(tous.filter(([, v]) => motif.test(v)).map(([c, v]) => `${c} → ${v}`)).toEqual([]);
  });

  it("aucune fiche ne porte de bloc `variables` (chiffres de gain)", () => {
    expect(tous.map(([c]) => c).filter((c) => c.includes(".variables."))).toEqual([]);
  });
});
