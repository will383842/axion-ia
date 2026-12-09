/**
 * La migration `apporteur_appels` (2026-12-09) est ADDITIVE : une table neuve, sans clé étrangère,
 * rien d'existant touché (AGENTS.md « DEUX conteneurs » : l'ancien conteneur doit continuer à tourner).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261209120000_apporteur_appels");
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

describe("migration apporteur_appels : additive", () => {
  it("ne contient que CREATE TABLE / CREATE INDEX IF NOT EXISTS de la table neuve", () => {
    const instructions = sql
      .split(";")
      .map((i) => i.trim())
      .filter(Boolean);
    for (const i of instructions) {
      expect(i).toMatch(
        /^(CREATE TABLE IF NOT EXISTS "apporteur_appels"|CREATE INDEX IF NOT EXISTS "apporteur_appels_)/,
      );
    }
    expect(instructions.filter((i) => i.startsWith("CREATE TABLE"))).toHaveLength(1);
  });

  it("ne supprime, ne renomme, n'écrit et ne modifie rien d'existant", () => {
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\b/i,
      /\bUPDATE\s+"/i,
      /\bINSERT\b/i,
      /\bRENAME\b/i,
      /\bTRUNCATE\b/i,
      /\bALTER\b/i,
      /\bCREATE TYPE\b/i,
      /\bREFERENCES\b/i,
      /\bFOREIGN KEY\b/i,
    ]) {
      expect(sql).not.toMatch(re);
    }
  });

  it("la décision est bornée en base, et le modèle est annoté RGPD", () => {
    expect(sql).toMatch(/CHECK \("decision" IN \('va_signer', 'rappeler', 'clore'\)\)/);
    expect(sql).toMatch(/CHECK \(\("decision" = 'clore'\) = \("revoir_le" IS NULL\)\)/);
    expect(schema).toMatch(/rgpd: dossier-client\nmodel ApporteurAppel \{/);
  });

  it("l'identifiant n'a pas de DEFAULT en base : le schéma Prisma le pose (migrate diff vide)", () => {
    expect(sql).not.toMatch(/gen_random_uuid/i);
    expect(schema).toMatch(
      /model ApporteurAppel \{\n\s+id\s+String\s+@id @default\(uuid\(\)\) @db\.Uuid/,
    );
  });
});
