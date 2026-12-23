/**
 * Génère `src/server/content-gen/quality/pages-cas-concrets.generated.ts` depuis le catalogue et les
 * contenus enrichis de `src/content/cas-concrets/`. À relancer quand l'un d'eux change.
 *
 * Usage : pnpm tsx scripts/content-gen/generer-index-cas-concrets.ts
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
import {
  construireIndexCasConcrets,
  type CasSource,
  type EnrichiSource,
} from "../../src/server/content-gen/quality/pages-cas-concrets";

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SOURCE = join(RACINE, "src/content/cas-concrets");
const SORTIE = join(RACINE, "src/server/content-gen/quality/pages-cas-concrets.generated.ts");
const lire = <T>(f: string): T => JSON.parse(readFileSync(join(SOURCE, f), "utf8")) as T;

async function main(): Promise<void> {
  const index = construireIndexCasConcrets(
    lire<CasSource[]>("catalogue-cas-concrets.json"),
    readdirSync(join(SOURCE, "enrichis"))
      .filter((f) => f.endsWith(".json"))
      .map((f) => lire<EnrichiSource>(`enrichis/${f}`)),
  );
  const code = `// fichier généré, ne pas modifier à la main (scripts/content-gen/generer-index-cas-concrets.ts)

import type { EntreeIndexCas } from "./pages-cas-concrets";

export const INDEX_CAS_CONCRETS: ReadonlyArray<EntreeIndexCas> = ${JSON.stringify(index)};
`;
  const config = await resolveConfig(SORTIE);
  writeFileSync(SORTIE, await format(code, { ...config, filepath: SORTIE }));
  console.log(`${index.length} cas écrits dans ${SORTIE}`);
}

void main();
