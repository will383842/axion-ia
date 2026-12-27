/** Décision du 27/12/2026 : aucun délai de paiement de la commission sur les pages publiques, le délai se lit au contrat. */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { AVANTAGES } from "../avantages";
import { chiffresPages } from "../chiffres";

/** La page primes reste fermée jusqu'à l'avenant : elle seule nomme encore une version. */
const PRIMES = "primes-et-challenges-apporteur-d-affaires.json";
const DOSSIER = join(__dirname, "..", "contenus");
/** Les citations (non affichées) reprennent le contrat mot pour mot : elles ne comptent pas. */
const contenus = readdirSync(DOSSIER)
  .filter((f) => f.endsWith(".json"))
  .map(
    (f) => [f, readFileSync(join(DOSSIER, f), "utf8").replace(/"citation": "[^"]*"/g, "")] as const,
  );

const DELAI =
  /(30|trente) jours (au plus )?(après|suivant)\b|sous (30|trente) jours|\b(10|dix) du mois|mois qui suit/i;

describe("délai de paiement de la commission", () => {
  it.each([
    "au plus tard 30 jours après.",
    "30 jours au plus après l'encaissement",
    "au plus tard le 10 du mois qui suit",
  ])("le contrôle reconnaît « %s »", (t) => expect(t).toMatch(DELAI));

  it("aucune page ne l'affiche", () => {
    expect(contenus.filter(([, t]) => DELAI.test(t)).map(([f]) => f)).toEqual([]);
  });

  it("la carte « paiement » renvoie au contrat, sans délai", () => {
    const texte = AVANTAGES.paiement?.texte(chiffresPages(true));
    expect(texte).toContain("dans le délai écrit dans votre contrat");
    expect(texte).not.toMatch(DELAI);
  });

  it("aucune page ouvrable ne nomme un numéro de version du contrat", () => {
    expect(
      contenus.filter(([f, t]) => f !== PRIMES && /version 2\.\d+/.test(t)).map(([f]) => f),
    ).toEqual([]);
  });
});
