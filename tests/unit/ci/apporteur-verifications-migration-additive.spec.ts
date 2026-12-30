/**
 * La migration `apporteur_verifications` est ADDITIVE : une table nouvelle et deux index, sans clé
 * étrangère, sans énumération Postgres, sans donnée. Le rollback met de côté sans rien supprimer.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261231120000_apporteur_verifications";
const MIGRATIONS = join(process.cwd(), "prisma", "migrations");
const lire = (f: string) => readFileSync(join(MIGRATIONS, NOM, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration apporteur_verifications : additive", () => {
  it("un CREATE TABLE IF NOT EXISTS et deux index IF NOT EXISTS, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(3);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "apporteur_verifications" \(/);
    for (const i of ins.slice(1)) expect(i).toMatch(/^CREATE INDEX IF NOT EXISTS /);
  });
  it("aucun DROP, DELETE, UPDATE, ALTER, clé étrangère ni énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("les deux listes fermées et la règle des numéros sont posées en CHECK", () => {
    const sql = lire("migration.sql");
    for (const colonne of ["origine", "reponse", "numeros"])
      expect(sql).toContain(`CONSTRAINT "apporteur_verifications_${colonne}_check"`);
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    const ins = instructions(lire("rollback.sql"));
    expect(ins[0]).toBe("BEGIN");
    expect(ins.at(-1)).toBe("COMMIT");
    for (const i of ins.slice(1, -1))
      expect(i).toMatch(/^ALTER (TABLE|INDEX) IF EXISTS .* RENAME TO /);
  });
  it("le schéma porte le modèle, annoté dossier client, sans relation", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const bloc = /\/\/\/ rgpd: dossier-client\nmodel ApporteurVerification \{[\s\S]*?\n\}/.exec(
      schema,
    )?.[0];
    expect(bloc).toBeDefined();
    expect(bloc).not.toContain("@relation");
  });
  it("l'horodatage suit la migration qui passe avant elle", () => {
    const PRECEDENTE = "20261231110000_apporteur_retours";
    expect(readdirSync(MIGRATIONS)).toContain(NOM);
    expect(NOM.slice(0, 14) > PRECEDENTE.slice(0, 14)).toBe(true);
  });
});
