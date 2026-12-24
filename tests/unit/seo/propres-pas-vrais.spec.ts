// @vitest-environment node
/** « vos propres cas / documents », jamais « vos vrais … » : garde contre le retour (lot 446). */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

const VRAIS = /(?<![\p{L}])vrai(?:e?s)? (?:cas|documents?|tâches?|dossiers|décisions)(?![\p{L}])/iu;

describe("messages et trame d'échange : « propres », pas « vrais »", () => {
  it.each(["src/messages/fr.json", "src/features/admin-imprimes/TrameEchangeApporteur.tsx"])(
    "%s",
    (chemin) => {
      const lignes = readFileSync(join(process.cwd(), chemin), "utf8")
        .split("\n")
        .filter((l) => VRAIS.test(l));
      expect(lignes).toEqual([]);
    },
  );
});

/** Aucun gain chiffré sans source dans les messages, même non affichés (reste relevé par la relecture 445). */
const GAIN_SANS_SOURCE =
  /\d+ ?(?:à \d+ ?)?h(?:eures)? (?:gagnées|libérées|récupérées|économisées)|\d+ ?(?:k|M) ?€ (?:à [^"]*)?par an|En production en \d/iu;

describe("messages : aucun gain chiffré sans source", () => {
  it("fr.json", () => {
    const lignes = readFileSync(join(process.cwd(), "src/messages/fr.json"), "utf8")
      .split("\n")
      .filter((l) => GAIN_SANS_SOURCE.test(l));
    expect(lignes).toEqual([]);
  });
});
