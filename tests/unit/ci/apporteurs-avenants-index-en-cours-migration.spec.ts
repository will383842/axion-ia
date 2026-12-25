/**
 * La migration `apporteurs_avenants_index_en_cours` ne change QUE des index : elle crée les deux nouveaux index
 * uniques partiels (une ligne en cours par apporteur ; une ligne enregistrée par apporteur et par version cible)
 * AVANT de retirer l'ancien, sans lire ni toucher aucune donnée. Le retour arrière recrée l'ancien index d'abord
 * (échec net, rien ne change, si les données ne le permettent plus) et ne supprime aucune ligne.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261219230000_apporteurs_avenants_index_en_cours",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const EN_COURS =
  'CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_un_en_cours_uniq" ON "apporteur_avenants"("apporteur_id") WHERE "statut" IN (\'propose\', \'accepte\')';
const ENREGISTRE =
  'CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_un_enregistre_par_version_uniq" ON "apporteur_avenants"("apporteur_id", "version_cible") WHERE "statut" = \'enregistre\'';
const ANCIEN =
  'CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_avenants_une_active_uniq" ON "apporteur_avenants"("apporteur_id") WHERE "statut" IN (\'propose\', \'accepte\', \'enregistre\')';

describe("migration apporteurs_avenants_index_en_cours : index seulement", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("crée les deux nouveaux index AVANT de retirer l'ancien, rien d'autre", () => {
    expect(instructions(lire("migration.sql"))).toEqual([
      EN_COURS,
      ENREGISTRE,
      'DROP INDEX IF EXISTS "apporteur_avenants_une_active_uniq"',
    ]);
  });

  it("aucune donnée lue ni modifiée, aucune table ni contrainte touchée", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|SELECT|TABLE|CONSTRAINT|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });

  it("le seul DROP vise l'ancien index, et il est le dernier", () => {
    const ins = instructions(lire("migration.sql"));
    const drops = ins.filter((i) => /\bDROP\b/i.test(i));
    expect(drops).toEqual(['DROP INDEX IF EXISTS "apporteur_avenants_une_active_uniq"']);
    expect(ins.at(-1)).toBe(drops[0]);
  });

  it("le retour arrière recrée l'ancien index EN PREMIER, puis retire les nouveaux, sans toucher aux lignes", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      ANCIEN,
      'DROP INDEX IF EXISTS "apporteur_avenants_un_enregistre_par_version_uniq"',
      'DROP INDEX IF EXISTS "apporteur_avenants_un_en_cours_uniq"',
      "COMMIT",
    ]);
  });

  it("l'ancien index du lot S1 est bien celui que la migration retire (même nom, même définition)", () => {
    const s1 = readFileSync(
      join(
        process.cwd(),
        "prisma",
        "migrations",
        "20261128180000_apporteurs_avenants",
        "migration.sql",
      ),
      "utf8",
    );
    expect(instructions(s1)).toContain(ANCIEN);
  });

  it("le commentaire du schéma décrit les deux nouveaux index", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const i = schema.indexOf("model ApporteurAvenant {");
    const commentaire = schema.slice(schema.lastIndexOf("\n\n", i), i);
    expect(commentaire).toContain(
      "une seule ligne EN COURS (statut IN propose, accepte) par apporteur",
    );
    expect(commentaire).toContain(
      "une\n/// seule ligne `enregistre` par apporteur ET par `versionCible`",
    );
    expect(commentaire).not.toContain("statut IN propose, accepte, enregistre");
  });
});
