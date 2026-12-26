/**
 * La migration `apporteur_factures_recues` (lot 4-F1) est ADDITIVE : une table neuve et vide, aucune table
 * existante touchée. Le retour arrière refuse dès qu'une facture existe.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const NOM = "20261226170000_apporteur_factures_recues";
const lire = (f: string) => readFileSync(join(RACINE, NOM, f), "utf8");
const plat = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .replace(/\s+/g, " ");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const bloc = schema.split("model ApporteurFactureRecue {")[1]!.split("\n}")[0]!;

describe("migration factures reçues : additive", () => {
  const sql = plat(lire("migration.sql"));

  it("vient après la migration des acceptations", () => {
    expect(readdirSync(RACINE)).toContain(
      "20261226160000_challenges_acceptations_presentation_lots",
    );
    expect("20261226160000_challenges_acceptations_presentation_lots" < NOM).toBe(true);
  });

  it("ne crée qu'une table et ne touche à aucune autre", () => {
    expect([...sql.matchAll(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)].map((m) => m[1])).toEqual([
      "apporteur_factures_recues",
    ]);
    expect(sql).not.toMatch(/ALTER TABLE|CREATE TYPE|FOREIGN KEY|REFERENCES|INSERT INTO|UPDATE "/);
    for (const m of sql.matchAll(/\bON "(\w+)"/g)) expect(m[1]).toBe("apporteur_factures_recues");
  });

  it("le schéma et la migration portent les mêmes colonnes", () => {
    const corps = lire("migration.sql")
      .split('"apporteur_factures_recues" (')[1]!
      .split("\n);")[0]!;
    const enBase = [...corps.matchAll(/^ {2}"(\w+)" /gm)].map((m) => m[1]!);
    const duSchema = [...bloc.matchAll(/^ {2}(\w+)[ \t]+\S+(?:[ \t].*)?$/gm)].map(
      (m) => m[0].match(/(?<!@)@map\("(\w+)"\)/)?.[1] ?? m[1]!,
    );
    expect(enBase.sort()).toEqual(duSchema.sort());
  });

  it("la base interdit la suppression et garde numéro et fichier uniques hors refus", () => {
    expect(sql).toContain('BEFORE UPDATE OR DELETE ON "apporteur_factures_recues"');
    expect(sql).toContain('BEFORE TRUNCATE ON "apporteur_factures_recues"');
    for (const c of ["numero_norme", "sha256"])
      expect(sql).toContain(
        `ON "apporteur_factures_recues" ("apporteur_id", "${c}") WHERE "statut" <> 'refusee'`,
      );
  });

  it("le retour arrière verrouille, refuse dès qu'une facture existe, puis retire, en une transaction", () => {
    expect(plat(lire("rollback.sql")).trim()).toMatch(
      /^BEGIN; LOCK TABLE "apporteur_factures_recues" IN ACCESS EXCLUSIVE MODE; DO \$\$ BEGIN IF EXISTS \(SELECT 1 FROM "apporteur_factures_recues"\) THEN RAISE EXCEPTION '[^']+'; END IF; END \$\$; DROP TABLE "apporteur_factures_recues"; DROP FUNCTION "apporteur_factures_recues_garde"\(\); COMMIT;$/,
    );
  });
});
