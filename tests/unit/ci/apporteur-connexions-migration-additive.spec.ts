/**
 * La migration `apporteur_connexions` (plan 2026-12-04, lot 7) est ADDITIVE : une table nouvelle et deux
 * index, sans clé étrangère, sans énumération Postgres, sans donnée. Le rollback met de côté sans rien supprimer.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261206090000_apporteur_connexions");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration apporteur_connexions : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("un CREATE TABLE IF NOT EXISTS et deux CREATE INDEX IF NOT EXISTS, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(3);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "apporteur_connexions" \(/);
    expect(ins[1]).toMatch(
      /^CREATE INDEX IF NOT EXISTS "apporteur_connexions_apporteur_id_debut_at_idx" ON "apporteur_connexions"\("apporteur_id", "debut_at" DESC\)$/,
    );
    expect(ins[2]).toMatch(
      /^CREATE INDEX IF NOT EXISTS "apporteur_connexions_debut_at_idx" ON "apporteur_connexions"\("debut_at"\)$/,
    );
  });
  it("aucun DROP, DELETE, UPDATE, ALTER, clé étrangère ni énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      'ALTER TABLE IF EXISTS "apporteur_connexions" RENAME TO "apporteur_connexions_mise_de_cote_20261206"',
      "COMMIT",
    ]);
  });
  it("l'horodatage est strictement postérieur à la migration qui la précédait sur main", () => {
    // Valeur fixe : dernière migration de main au moment du lot (ls prisma/migrations | sort).
    const PRECEDENTE = "20261205120000_gsc_inspections_inspection_complete";
    const nom = "20261206090000_apporteur_connexions";
    expect(existsSync(DOSSIER)).toBe(true);
    expect(readdirSync(join(process.cwd(), "prisma", "migrations"))).toContain(nom);
    expect(nom.slice(0, 14) > PRECEDENTE.slice(0, 14)).toBe(true);
  });
});
