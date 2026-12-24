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
