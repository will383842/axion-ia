/**
 * La migration `apporteur_liste_carnet` est ADDITIVE : trois tables neuves, rien d'existant touché.
 * Le rollback met de côté, sans rien détruire.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261226190000_apporteur_liste_carnet",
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
const TABLES = [
  ["apporteur_liste", "ApporteurListe"],
  ["apporteur_liste_interlocuteurs", "ApporteurListeInterlocuteur"],
  ["apporteur_transmissions", "ApporteurTransmission"],
] as const;

describe("migration apporteur_liste_carnet : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("ne crée que les trois tables et leurs index", () => {
    for (const i of instructions(lire("migration.sql"))) {
      expect(i).toMatch(
        /^CREATE (?:TABLE|(?:UNIQUE )?INDEX) IF NOT EXISTS "apporteur_(liste|trans)/,
      );
      expect(i).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE|RENAME|ALTER|REFERENCES|FOREIGN KEY)\b/i);
    }
  });

  it.each(TABLES)("%s : schéma et migration portent les mêmes colonnes, sans relation", (t, m) => {
    const table = lire("migration.sql").split(`TABLE IF NOT EXISTS "${t}" (`)[1]!.split("\n);")[0]!;
    const enBase = [...table.matchAll(/^ {4}"(\w+)" /gm)].map((l) => l[1]!);
    const bloc = schema.split(`model ${m} {`)[1]!.split("\n}")[0]!;
    const duSchema = [...bloc.matchAll(/^ {2}(\w+)\s+\w+\??(?:\s.*)?$/gm)].map(
      (l) => l[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? l[1]!,
    );
    expect(enBase.sort()).toEqual(duSchema.sort());
    expect(bloc).not.toContain("@relation");
    expect(bloc).toContain(`@@map("${t}")`);
  });

  it("le rollback ne fait que renommer, tout ce que la migration crée", () => {
    const sql = lire("migration.sql");
    const retour = instructions(lire("rollback.sql"));
    for (const i of retour)
      expect(i).toMatch(/^(?:BEGIN|COMMIT|ALTER (?:TABLE|INDEX) .* RENAME .*_r1226d")$/);
    const tout = retour.join(";");
    for (const m of sql.matchAll(/CONSTRAINT "(\w+)"/g))
      expect(tout).toContain(`RENAME CONSTRAINT "${m[1]}" TO`);
    for (const m of sql.matchAll(/INDEX IF NOT EXISTS "(\w+)"/g))
      expect(tout).toContain(`ALTER INDEX "${m[1]}" RENAME TO`);
    for (const [t] of TABLES) expect(tout).toContain(`ALTER TABLE "${t}" RENAME TO`);
  });
});
