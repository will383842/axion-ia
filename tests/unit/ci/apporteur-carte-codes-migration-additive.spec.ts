/**
 * La migration `apporteur_carte_codes` (cartes de visite, PR 1) est ADDITIVE : une table nouvelle et un index
 * unique, sans clé étrangère, sans énumération, sans donnée. Le rollback met de côté sans rien supprimer.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261208160000_apporteur_carte_codes";
const DOSSIER = join(process.cwd(), "prisma", "migrations", NOM);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration apporteur_carte_codes : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("exactement deux instructions : la table et l'index unique", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(2);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "apporteur_carte_codes" \(/);
    expect(ins[1]).toBe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_carte_codes_apporteur_id_key" ON "apporteur_carte_codes"("apporteur_id")',
    );
  });
  it("aucun DROP, ALTER, UPDATE, DELETE, INSERT, clé étrangère ni énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("le rollback renomme seulement : BEGIN, trois renommages, COMMIT", () => {
    const ins = instructions(lire("rollback.sql"));
    expect(ins).toHaveLength(5);
    expect(ins[0]).toBe("BEGIN");
    expect(ins[4]).toBe("COMMIT");
    for (const i of ins.slice(1, 4)) expect(i).toMatch(/\bRENAME\b/);
    for (const i of ins) expect(i).not.toMatch(/\b(?:DROP|DELETE|UPDATE|TRUNCATE|INSERT)\b/i);
  });
  it("l'horodatage est strictement postérieur à la migration qui la précédait sur main", () => {
    const PRECEDENTE = "20261208150000_pilotage_seo_v2_indexation";
    expect(readdirSync(join(process.cwd(), "prisma", "migrations"))).toContain(NOM);
    expect(NOM.slice(0, 14) > PRECEDENTE.slice(0, 14)).toBe(true);
  });
  it("le modèle Prisma n'a aucune relation", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const bloc = /model ApporteurCarteCode \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(bloc).not.toBe("");
    expect(bloc).not.toMatch(/@relation|ApporteurReseau/);
  });
});
