/**
 * La migration `empreintes_interdites` (F14 lot B) est ADDITIVE : une table neuve, rien d'existant
 * touché ; l'ancien conteneur l'ignore.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261227090000_empreintes_interdites");
const sansCommentaires = (f: string): string =>
  readFileSync(join(DOSSIER, f), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

describe("migration empreintes_interdites : additive", () => {
  it("migration.sql et rollback.sql existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("ne crée que la table et son unicité", () => {
    const sql = sansCommentaires("migration.sql");
    expect(sql).toMatch(/CREATE TABLE "empreintes_interdites"/);
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "empreintes_interdites_empreinte_origine_cible_id_key"/,
    );
    expect(sql.match(/\bCREATE\b/g)).toHaveLength(2);
  });
  it("ne supprime, ne modifie ni n'écrit rien d'existant", () => {
    const sql = sansCommentaires("migration.sql");
    for (const re of [/\bDROP\b/i, /\bDELETE\b/i, /\bUPDATE\b/i, /\bINSERT\b/i, /\bALTER\b/i]) {
      expect(sql).not.toMatch(re);
    }
  });
  it("le retour arrière ne supprime que la nouvelle table", () => {
    expect(sansCommentaires("rollback.sql").trim()).toBe(
      'DROP TABLE IF EXISTS "empreintes_interdites";',
    );
  });
});
