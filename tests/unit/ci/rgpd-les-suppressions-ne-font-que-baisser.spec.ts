/**
 * CLIQUET 39-5 — LES SUPPRESSIONS DE DONNÉES NE FONT QUE BAISSER (plan 39, §7 ; #2848).
 *
 * Règle du propriétaire : on ne SUPPRIME pas de données de personnes, on les neutralise.
 * Ce test compte, dans `src/`, les appels de suppression :
 *   - `.delete(` et `.deleteMany(` ;
 *   - `DELETE FROM` (SQL brut, `$executeRaw`, `$executeRawUnsafe`, chaînes SQL) ;
 *   - `$executeRaw` / `$executeRawUnsafe` dont la requête contient DELETE sans `FROM` contigu.
 *
 * Le plafond et la liste fichier → nombre sont figés dans
 * `tests/unit/ci/rgpd-suppressions-plafond.json`. Le compte ne peut que BAISSER :
 *   - il dépasse le plafond (total ou fichier) → rouge ;
 *   - il est descendu → rouge aussi, avec la consigne de mettre le plafond à jour
 *     (sinon la marge libérée autoriserait une régression ailleurs).
 *
 * AUCUNE exception nommée : même le pilote (`supprimerDonneesPilote`) est compté.
 * Exclus seulement : tests, scripts de migration, `prisma/migrations` (hors `src/` ou fichiers de test).
 *
 * Pour recaler le plafond après une baisse :
 *   RGPD_PLAFOND_ECRIRE=1 pnpm vitest run tests/unit/ci/rgpd-les-suppressions-ne-font-que-baisser.spec.ts
 */

import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const PLAFOND = "tests/unit/ci/rgpd-suppressions-plafond.json";

type Plafond = { total: number; parFichier: Record<string, number> };

const EST_TEST = /(\.(spec|test)\.[cm]?[jt]sx?$|(^|\/)__tests__\/|(^|\/)__mocks__\/)/;
const EST_MIGRATION = /(^|\/)(migrations?|prisma\/migrations)\//;

export function sansCommentaires(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:])\/\/.*$/gm, "$1");
}

export function compterSuppressions(source: string): number {
  const code = sansCommentaires(source);
  const delegues = (code.match(/\.\s*(deleteMany|delete)\s*\(/g) ?? []).length;
  const deleteFrom = (code.match(/\bDELETE\s+FROM\b/gi) ?? []).length;
  let rawSansFrom = 0;
  for (const m of code.matchAll(/\$executeRaw(?:Unsafe)?\b/g)) {
    const fenetre = code.slice(m.index, m.index + 400);
    if (/\bDELETE\b/i.test(fenetre) && !/\bDELETE\s+FROM\b/i.test(fenetre)) rawSansFrom++;
  }
  return delegues + deleteFrom + rawSansFrom;
}

function fichiersSource(): string[] {
  return execFileSync("git", ["ls-files", "-z", "src"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter((f) => f !== "")
    .filter((f) => /\.(ts|tsx|mts|cts|mjs|js|sql)$/.test(f))
    .filter((f) => !EST_TEST.test(f) && !EST_MIGRATION.test(f));
}

function mesurer(): Plafond {
  const parFichier: Record<string, number> = {};
  for (const f of fichiersSource()) {
    const n = compterSuppressions(readFileSync(f, "utf8"));
    if (n > 0) parFichier[f] = n;
  }
  const trie = Object.fromEntries(
    Object.entries(parFichier).sort(([a], [b]) => a.localeCompare(b)),
  );
  return { total: Object.values(trie).reduce((a, b) => a + b, 0), parFichier: trie };
}

describe("cliquet 39-5 : les suppressions ne font que baisser", () => {
  const mesure = mesurer();

  if (process.env.RGPD_PLAFOND_ECRIRE === "1") {
    writeFileSync(PLAFOND, JSON.stringify(mesure, null, 2) + "\n");
  }
  const plafond: Plafond = JSON.parse(readFileSync(PLAFOND, "utf8"));

  it("le détecteur voit les formes de suppression et ignore les commentaires", () => {
    expect(compterSuppressions("await tx.personne.deleteMany({ where: {} });")).toBe(1);
    expect(compterSuppressions("await tx.personne.delete({ where: { id } });")).toBe(1);
    expect(compterSuppressions("await db.$executeRaw`DELETE FROM x WHERE a = 1`;")).toBe(1);
    expect(compterSuppressions('await db.$executeRawUnsafe("DELETE\\n  FROM x");')).toBe(1);
    expect(compterSuppressions("// tx.a.deleteMany(\n/* x.delete( */")).toBe(0);
  });

  it("le total ne dépasse pas le plafond", () => {
    expect(
      mesure.total,
      `Suppressions : ${mesure.total} > plafond ${plafond.total}. Neutralise (vider, dater, garder la ligne) au lieu de supprimer.`,
    ).toBeLessThanOrEqual(plafond.total);
  });

  it("aucun fichier ne dépasse son plafond (fichier absent de la liste = plafond 0)", () => {
    const depasse = Object.entries(mesure.parFichier)
      .filter(([f, n]) => n > (plafond.parFichier[f] ?? 0))
      .map(([f, n]) =>
        f in plafond.parFichier
          ? `${f}: ${n} > ${plafond.parFichier[f]}`
          : `${f}: ${n} > 0 (fichier absent du plafond : nouveau, ou déplacé/renommé ? Un fichier renommé garde son compte sous son ancien nom dans ${PLAFOND} : recale-le avec RGPD_PLAFOND_ECRIRE=1 sans augmenter le total)`,
      );
    expect(depasse).toEqual([]);
  });

  it("le plafond est exactement la mesure : s'il a baissé, mets le plafond à jour", () => {
    expect(
      mesure,
      "La mesure diffère du plafond (suppressions en baisse, ou fichier renommé/déplacé) : mets à jour " +
        PLAFOND +
        " (RGPD_PLAFOND_ECRIRE=1 pnpm vitest run <ce test>) dans le même commit. Le total ne doit pas monter.",
    ).toEqual(plafond);
  });
});
