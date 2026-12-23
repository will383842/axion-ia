/**
 * La migration `rendez_vous_arrivees` (C7a) est ADDITIVE : une table nouvelle, un index unique, aucune
 * clé étrangère ni énumération. Le retour arrière supprime la SEULE table nouvelle.
 * Le test lit SA migration par son nom : une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261207180000_rendez_vous_arrivees");
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration rendez_vous_arrivees : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("un CREATE TABLE et un index unique, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(2);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "rendez_vous_arrivees" \(/);
    expect(ins[1]).toBe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "rendez_vous_arrivees_event_uri_key" ON "rendez_vous_arrivees"("event_uri")',
    );
  });
  it("aucun DROP, ALTER, UPDATE, DELETE, clé étrangère ni énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b/i,
      );
  });
  it("les colonnes d'arrivée sont facultatives et bornées", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain('"page_arrivee" VARCHAR(300),');
    expect(sql).toContain('"canal_arrivee" VARCHAR(20),');
    expect(sql).toContain('"event_uri" VARCHAR(255) NOT NULL');
  });
  it("le retour arrière ne supprime que la table nouvelle", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      'DROP TABLE IF EXISTS "rendez_vous_arrivees"',
      "COMMIT",
    ]);
  });
});
