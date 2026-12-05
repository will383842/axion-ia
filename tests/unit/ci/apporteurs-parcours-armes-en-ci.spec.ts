/**
 * CLIQUET — aucun parcours apporteur n'est sauté en CI sans motif écrit, et l'armement ne dépend plus
 * de l'ordre de chargement des fichiers.
 *
 * Constat du 2026-12-05 (run 47485246413, sha 74543424d) : seule `11-espace-toutes-les-pages` posait
 * `APPORTEUR_BAC_A_SABLE=1` en CI. Playwright charge les fichiers par ordre alphabétique dans le processus
 * principal : les spécs 01 à 10 (48 tests) étaient sautées en silence, les spécs 12 à 17 jouées. Un bilan
 * affirmait « toutes sautées » ; c'était faux, et l'inverse (« toutes jouées ») l'était aussi.
 *
 * Règle : chaque spéc de `tests/e2e/apporteurs-ui/` appelle `sauterSansBacASable()` (module partagé
 * `outillage/bac-a-sable.ts`) et n'a aucune garde maison sur la variable. Tout autre `test.skip(...)` /
 * `test.fixme(...)` porte un motif écrit (chaîne littérale).
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { armerBacASable, baseLocaleE2e } from "../../e2e/apporteurs-ui/outillage/bac-a-sable";

const RACINE = join(process.cwd(), "tests", "e2e");
const DOSSIER = join(RACINE, "apporteurs-ui");
const SPECS = [
  ...readdirSync(DOSSIER)
    .filter((f) => f.endsWith(".spec.ts"))
    .map((f) => join(DOSSIER, f)),
  join(RACINE, "visite-ui-console-apporteurs.spec.ts"),
];

/**
 * Parcours volontairement NON joués par Gate B, avec leur motif : ils exigent les faux R2 / SIRENE / ClamAV
 * du bac à sable local, que Gate B n'a pas (voir `apporteur-parcours-complet/outillage/LISEZ-MOI.md`).
 */
const HORS_GATE_B: Record<string, string> = {
  "apporteur-parcours-complet.spec.ts": "faux R2/SIRENE/ClamAV absents de Gate B",
  "apporteur-changement-rib.spec.ts": "faux R2/SIRENE/ClamAV absents de Gate B",
};

/** Texte des appels `test.skip(` / `test.fixme(`, parenthèses équilibrées. */
function appels(src: string): string[] {
  const out: string[] = [];
  const re = /\btest\.(skip|fixme)\(/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    let prof = 1;
    let i = re.lastIndex;
    while (i < src.length && prof > 0) {
      if (src[i] === "(") prof++;
      else if (src[i] === ")") prof--;
      i++;
    }
    out.push(src.slice(m.index, i));
  }
  return out;
}

describe("parcours apporteurs : armement unique en CI", () => {
  it("trouve les spécs à garder", () => {
    expect(SPECS.length).toBeGreaterThan(25);
  });

  for (const f of SPECS) {
    const nom = f.slice(RACINE.length + 1);
    it(`${nom} : armement partagé, aucune garde maison, motifs écrits`, () => {
      const src = readFileSync(f, "utf8");
      expect(src, "appeler sauterSansBacASable() en tête de fichier").toMatch(
        /^sauterSansBacASable\(\);$/m,
      );
      expect(src).toMatch(/from "(\.\/outillage|\.\/apporteurs-ui\/outillage)\/bac-a-sable"/);
      expect(
        src,
        "ne pas poser APPORTEUR_BAC_A_SABLE dans la spéc : l'armement dépendrait de l'ordre de chargement",
      ).not.toMatch(/process\.env\["APPORTEUR_BAC_A_SABLE"\]\s*=[^=]/);
      expect(src, "garde maison sur la variable : utiliser sauterSansBacASable()").not.toMatch(
        /test\.skip\(\s*process\.env\["APPORTEUR_BAC_A_SABLE"\]/,
      );
      for (const a of appels(src)) {
        expect(a, "test.skip/fixme sans motif écrit").toMatch(/["'`][^"'`]{15,}["'`]/);
      }
      expect(src).not.toMatch(/\btest\.(describe\.)?(skip|fixme)\(\s*\)/);
      expect(src).not.toMatch(/\b(test|describe)\.only\(/);
    });
  }

  it("les deux parcours hors Gate B ont un motif écrit ici et dans leur garde", () => {
    for (const [f, motif] of Object.entries(HORS_GATE_B)) {
      expect(motif.length).toBeGreaterThan(10);
      const src = readFileSync(join(RACINE, f), "utf8");
      expect(src).toMatch(/faux R2\/SIRENE\/ClamAV/);
    }
  });

  it("armerBacASable : CI + base locale e2e = armé ; base distante ou hors CI = non armé", () => {
    const sauve = { ...process.env };
    try {
      delete process.env["APPORTEUR_BAC_A_SABLE"];
      process.env["CI"] = "1";
      process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion_ia_e2e?schema=public";
      expect(armerBacASable()).toBe(true);
      delete process.env["APPORTEUR_BAC_A_SABLE"];
      process.env["DATABASE_URL"] = "postgresql://u:p@db.prod.example:5432/axion_ia_e2e";
      expect(armerBacASable()).toBe(false);
      process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/production";
      expect(baseLocaleE2e()).toBe(false);
      expect(armerBacASable()).toBe(false);
      delete process.env["CI"];
      process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/axion_ia_e2e";
      expect(armerBacASable()).toBe(false);
    } finally {
      for (const k of Object.keys(process.env)) if (!(k in sauve)) delete process.env[k];
      Object.assign(process.env, sauve);
    }
  });
});
