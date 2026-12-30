/**
 * Les cinq pages prestation × Grenoble ne doivent plus porter de promesse absolue, de jargon,
 * de phrase cassée ni de référence client supposée. Lit le texte du fichier, commentaires exclus.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const texte = readFileSync(join(process.cwd(), "src/content/villes/copy/grenoble.ts"), "utf8")
  .split("\n")
  .filter((ligne) => !/^\s*(\/\/|\/?\*)/.test(ligne))
  .join("\n");

const INTERDITS: ReadonlyArray<readonly [string, RegExp]> = [
  ["forfait fixe", /forfait fixe|fixed flat-rate|fixed package/i],
  ["devis ferme", /devis ferme|firm quote/i],
  ["zéro aléa ou extraction", /z[ée]ro (?:al[ée]a|extraction|technical)/i],
  ["serveurs", /vers nos serveurs|to our servers/i],
  [
    "données chez vous",
    /exclusivement sur vos|exclusively on your|toujours chez vous|always with you/i,
  ],
  ["UE par défaut", /UE par défaut|EU data hosting by default/i],
  ["coupure ou compensation", /downtime|compensation/i],
  ["outils immédiats", /le soir même|lendemain matin|same evening|next morning/i],
  ["toujours", /toujours en présentiel|always in person/i],
  ["tous nos déploiements", /tous nos déploiements|all our deployments/i],
  ["phrase cassée", /Confidentialité assurée|Confidentiality ensured/i],
  [
    "jargon",
    /\b(?:SOW|lock-in|kick-?off|runbook|roadmap|workflows?|end-to-end|POC|build|stack|RAG|wireframes|fine-tuning)\b/i,
  ],
  [
    "superlatif non prouvé",
    /premier pôle|unique en province|trop élevé pour|leading provincial|unique provincial|too high for|capitale française|Silicon Valley/i,
  ],
  [
    "référence supposée",
    /nous (?:accompagnons régulièrement|avons mené)|we (?:regularly support|have led)|nos participants|our participants/i,
  ],
  [
    "mots interdits",
    /Qualiopi|certifié|\bgaranti|intégrateur|freelance|interlocuteur unique|abonnement|consultants? seniors?/i,
  ],
  ["prénom", /\bWill\b/],
];

describe("Grenoble : textes locaux sans promesse excessive", () => {
  it("le fichier est bien lu", () => {
    expect(texte.length).toBeGreaterThan(5_000);
  });

  it.each(INTERDITS)("%s", (_nom, motif) => {
    expect(texte.match(new RegExp(motif.source, `${motif.flags}g`)) ?? []).toEqual([]);
  });
});
