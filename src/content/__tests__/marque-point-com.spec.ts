/**
 * Règle d'or de la charte (§ 0) : on écrit « Axion-IA.com », jamais « Axion-IA » seul
 * dans les textes publics visibles. Ce verrou a deux volets :
 *   1. aucune source publique ne contient « Axion-IA.com.com » (une substitution ne
 *      doit JAMAIS rajouter .com à un nom qui l'a déjà) ;
 *   2. les messages FR et les titres de gabarit n'écrivent plus « Axion-IA » seul.
 * Hors périmètre : documents réglementaires, raison sociale AXION IA SAS, domaines,
 * e-mails, slugs, identifiants techniques.
 */
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(__dirname, "..", "..", "..");
const SEUL = /(?<![\w/@.\-#:])Axion-IA(?!\.com)(?![-\w])/;

function fichiersSuivis(): string[] {
  return execSync("git ls-files src", { cwd: RACINE, encoding: "utf8", maxBuffer: 1 << 28 })
    .split("\n")
    .filter((f) => /\.(ts|tsx|json|mdx?)$/.test(f))
    .filter((f) => !f.endsWith("marque-point-com.spec.ts"));
}

describe("marque « Axion-IA.com » (charte § 0)", () => {
  it("n'écrit jamais « Axion-IA.com.com »", () => {
    const fautifs = fichiersSuivis().filter((f) =>
      /Axion-IA\.com\\?\.com/i.test(readFileSync(join(RACINE, f), "utf8")),
    );
    expect(fautifs).toEqual([]);
  });

  it("src/messages/fr.json n'écrit plus « Axion-IA » seul", () => {
    const lignes = readFileSync(join(RACINE, "src/messages/fr.json"), "utf8").split("\n");
    // « Observatoire Axion-IA 2026 » est la mention de citation exigée par la licence CC BY :
    // figée, elle reste telle quelle (STUDY_ATTRIBUTION, generateurs et FAQ).
    const sansAttribution = (l: string) => l.replace(/Observatoire Axion-IA 2026/g, "");
    expect(lignes.filter((l) => SEUL.test(sansAttribution(l)) && !/alternateName/.test(l))).toEqual(
      [],
    );
  });

  it("le gabarit de titre et le nom d'affichage portent .com", () => {
    const layout = readFileSync(join(RACINE, "src/app/[locale]/layout.tsx"), "utf8");
    expect(layout).toContain('template: "%s · Axion-IA.com"');
    const seo = readFileSync(join(RACINE, "src/lib/seo.ts"), "utf8");
    expect(seo).toContain('TITLE_BRAND_SUFFIX = " · Axion-IA.com"');
  });
});
