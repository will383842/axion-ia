/**
 * La migration `presentation_complements` est ADDITIVE : une table neuve, rien d'existant touché.
 * Le rollback met de côté, sans rien détruire.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261226180000_presentation_complements",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join(" ")
    .replace(/\s+/g, " ")
    .split(";")
    .map((i) => i.trim())
    .filter(Boolean);

const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const bloc = schema.split("model PresentationComplement {")[1]?.split("\n}")[0] ?? "";

describe("migration presentation_complements : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("ne crée qu'une table et ses index, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(4);
    for (const i of ins) {
      expect(i).toMatch(/^CREATE (?:TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS "presentation_compl/);
      expect(i).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE|RENAME|ALTER|REFERENCES|FOREIGN KEY)\b/i);
    }
  });

  it("porte les CHECK et l'index unique partiel", () => {
    const sql = instructions(lire("migration.sql")).join(";");
    for (const attendu of [
      `CHECK ("type" IN ('telephone', 'adresse', 'code_postal', 'ville', 'page_linkedin'))`,
      `CHECK ("statut" IN ('propose', 'valide', 'refuse'))`,
      `CHECK (("statut" = 'propose') = ("decide_le" IS NULL))`,
      `CHECK ("essais" >= 0)`,
      `CHECK ("emis_le" IS NULL OR "statut" = 'valide')`,
      `ON "presentation_complements"("presentation_id", "type") WHERE "statut" = 'propose'`,
    ])
      expect(sql).toContain(attendu);
  });

  it("schéma et migration portent les mêmes colonnes, sans relation", () => {
    const enBase = [...lire("migration.sql").matchAll(/^ {4}"(\w+)" /gm)].map((l) => l[1]!);
    const duSchema = [...bloc.matchAll(/^ {2}(\w+)\s+\w+\??(?:\s.*)?$/gm)].map(
      (l) => l[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? l[1]!,
    );
    expect(enBase.sort()).toEqual(duSchema.sort());
    expect(bloc).not.toContain("@relation");
  });

  it("le rollback ne fait que renommer, tout ce que la migration crée", () => {
    const sql = lire("migration.sql");
    const retour = instructions(lire("rollback.sql"));
    for (const i of retour)
      expect(i).toMatch(/^(?:BEGIN|COMMIT|ALTER (?:TABLE|INDEX) .* RENAME .*_r1226c")$/);
    const tout = retour.join(";");
    for (const m of sql.matchAll(/CONSTRAINT "(\w+)"/g))
      expect(tout).toContain(`RENAME CONSTRAINT "${m[1]}" TO`);
    for (const m of sql.matchAll(/INDEX IF NOT EXISTS "(\w+)"/g))
      expect(tout).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
    expect(tout).toContain('ALTER TABLE "presentation_complements" RENAME TO');
  });
});
