/**
 * Génère `src/server/realisations-concretes/donnees.generated.ts` depuis un dossier de lots.
 *
 * Usage :
 *   pnpm tsx scripts/realisations-concretes/generer-donnees.ts <dossier>           # écrit le fichier
 *   pnpm tsx scripts/realisations-concretes/generer-donnees.ts <dossier> --check   # échoue s'il y a un écart
 *
 * ⚠️ Les lots source (`lot-1.md` … `lot-10.md`, `lot-6b.md`) NE SONT PAS dans le dépôt : ils vivent
 * hors dépôt, chez Will. Ce script ne peut donc être rejoué que par qui détient ce dossier ; la CI
 * ne le rejoue pas. `--check` sert à vérifier, avec le dossier sous la main, que le fichier commité
 * en est bien la sortie exacte.
 *
 * La sortie passe par Prettier (config du dépôt) : elle est identique, à l'octet, au fichier commité.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { format, resolveConfig } from "prettier";
import {
  analyserLot,
  validerRealisations,
} from "../../src/server/realisations-concretes/analyse-lots";
import type { RealisationConcrete } from "../../src/server/realisations-concretes/types";

const RACINE = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SORTIE = join(RACINE, "src/server/realisations-concretes/donnees.generated.ts");

const numero = (nom: string) => Number(/lot-(\d+)/i.exec(nom)?.[1] ?? 0);
/** Par numéro de lot, puis par nom : « lot-6.md » avant « lot-6b.md », ordre stable. */
export const comparerLots = (a: string, b: string) =>
  numero(a) - numero(b) || (a < b ? -1 : a > b ? 1 : 0);

async function contenu(toutes: ReadonlyArray<RealisationConcrete>): Promise<string> {
  const brut = `// fichier généré, ne pas modifier à la main (scripts/realisations-concretes/generer-donnees.ts)\n\nimport type { RealisationConcrete } from "./types";\n\nexport const REALISATIONS: ReadonlyArray<RealisationConcrete> = ${JSON.stringify(toutes, null, 2)};\n`;
  const config = (await resolveConfig(SORTIE)) ?? {};
  return format(brut, { ...config, filepath: SORTIE });
}

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const verifier = args.includes("--check");
  const dossier = args.find((a) => !a.startsWith("--"));
  if (!dossier) {
    console.error("Usage : generer-donnees.ts <dossier> [--check]");
    return 1;
  }
  const fichiers = readdirSync(dossier)
    .filter((f) => /^lot-\d+.*\.md$/i.test(f))
    .sort(comparerLots);
  const toutes: RealisationConcrete[] = [];
  for (const f of fichiers) toutes.push(...analyserLot(f, readFileSync(join(dossier, f), "utf8")));
  const erreurs = validerRealisations(toutes);
  if (erreurs.length > 0) {
    for (const e of erreurs) console.error(`${e.id} : ${e.message}`);
    return 1;
  }
  const attendu = await contenu(toutes);
  if (verifier) {
    if (readFileSync(SORTIE, "utf8") !== attendu) {
      console.error(
        `Écart : ${SORTIE} n'est pas la sortie de ce dossier (${toutes.length} fiches).`,
      );
      return 1;
    }
    console.log(`${toutes.length} fiches : le fichier commité est identique à la sortie.`);
    return 0;
  }
  writeFileSync(SORTIE, attendu);
  console.log(`${toutes.length} fiches écrites dans ${SORTIE}`);
  return 0;
}

void main().then((code) => process.exit(code));
