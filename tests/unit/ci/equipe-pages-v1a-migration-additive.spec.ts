/**
 * Migration `equipe_pages_v1a` (fiche M1a) : ADDITIVE. Six tables neuves, deux clés étrangères vers
 * `team_members` écrites dans le `CREATE TABLE`, aucune donnée. Le rollback renomme sans rien supprimer.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261207090000_equipe_pages_v1a");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const TABLES = [
  "team_page_brouillons",
  "team_page_refus",
  "team_member_redirections",
  "team_member_textes",
  "team_page_ameliorations",
  "team_page_controles",
];
const CLE = 'REFERENCES "team_members"("id") ON DELETE CASCADE';

describe("migration equipe_pages_v1a : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("seulement des CREATE TABLE / CREATE (UNIQUE) INDEX IF NOT EXISTS, six tables", () => {
    const ins = instructions(lire("migration.sql"));
    for (const i of ins) expect(i).toMatch(/^CREATE (?:TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS "/);
    const tables = ins
      .filter((i) => i.startsWith("CREATE TABLE"))
      .map((i) => /^CREATE TABLE IF NOT EXISTS "([^"]+)"/.exec(i)?.[1]);
    expect(tables).toEqual(TABLES);
  });
  it("deux clés étrangères exactement, vers team_members, en cascade", () => {
    const sql = lire("migration.sql");
    expect(sql.split(CLE)).toHaveLength(3);
    const reste = sql.split(CLE).join("");
    for (const i of instructions(reste))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      ...TABLES.map((t) => `ALTER TABLE IF EXISTS "${t}" RENAME TO "${t}_archive"`),
      "COMMIT",
    ]);
  });
  it("aucune table ne porte une colonne slug", () => {
    expect(lire("migration.sql")).not.toMatch(/"slug"/i);
  });
  it("les listes fermées sont posées", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain(`CHECK ("nature" IN ('amelioration', 'similarite'))`);
    expect(sql).toContain(
      `CHECK ("etat" IN ('en_attente', 'en_cours', 'terminee', 'terminee_partielle', 'repli', 'eteinte'))`,
    );
  });
});
