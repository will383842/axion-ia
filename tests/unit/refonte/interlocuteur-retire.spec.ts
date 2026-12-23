/**
 * Décision du dirigeant : on ne promet plus une personne unique, une ÉQUIPE suit le dossier. Ces trois fichiers de
 * texte ne doivent plus contenir les anciennes formules.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

const FICHIERS = [
  "src/app/[locale]/_accueil/contenu.ts",
  "src/components/services/ServiceJourneyBand.tsx",
  "src/app/[locale]/equipe/_v2027/contenu-2027.ts",
];

const FORMULES =
  /seul\s+interlocuteur|interlocuteur\s+unique|même\s+personne|toujours\s+la\s+même|même\s+équipe/i;

describe("l'idée d'interlocuteur unique est retirée des textes publics", () => {
  it.each(FICHIERS)("%s", (fichier) => {
    const texte = readFileSync(resolve(process.cwd(), fichier), "utf8").normalize("NFC");
    expect(texte.match(FORMULES)?.[0]).toBeUndefined();
  });

  it.each([
    "Un seul interlocuteur.",
    "Interlocuteur unique",
    "Une même personne suit votre dossier",
    "toujours la même",
  ])("le motif reconnaît « %s »", (phrase) => {
    expect(phrase).toMatch(FORMULES);
  });
});
