/**
 * La migration `challenges_reserve_apres` est ADDITIVE : une seule colonne nullable sans défaut, aucune donnée
 * écrite. La colonne n'entre pas dans l'empreinte d'un challenge. Le rollback met de côté.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20270101220000_challenges_reserve_apres",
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

describe("migration challenges_reserve_apres : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("une seule instruction : la colonne, nullable, sans défaut ni clé", () => {
    expect(instructions(lire("migration.sql"))).toEqual([
      'ALTER TABLE "challenges_apporteur" ADD COLUMN "reserve_apres_id" UUID',
    ]);
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      'ALTER TABLE "challenges_apporteur" RENAME COLUMN "reserve_apres_id" TO "reserve_apres_id_retire_20270101"',
    ]);
  });
  it("le schéma porte la colonne, optionnelle et sans défaut", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const modele = schema.split("model ChallengeApporteur {")[1]!.split("\n}")[0]!;
    expect(modele).toMatch(/^ {2}reserveApresId +String\? +@map\("reserve_apres_id"\) @db\.Uuid$/m);
  });
});
