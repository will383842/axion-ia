/**
 * G9-14a — la migration des colonnes `faq` et `liens` est additive et rejouable.
 * Lecture du texte SQL seulement : aucune base.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = join(process.cwd(), "prisma/migrations");
const dossiers = readdirSync(MIGRATIONS).filter((d) => d.endsWith("_image_bank_faq_liens_fiche"));
const sql = readFileSync(join(MIGRATIONS, dossiers[0] ?? "", "migration.sql"), "utf8");
// SQL exécutable = sans les commentaires de tête (ils citent les mots interdits).
const instructions = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n")
  .split(";")
  .map((i) => i.replace(/\s+/g, " ").trim())
  .filter(Boolean);

describe("migration image_bank_faq_liens_fiche", () => {
  it("n'existe qu'en un seul dossier", () => {
    expect(dossiers).toEqual(["20261203120000_image_bank_faq_liens_fiche"]);
  });

  it("contient exactement les deux ADD COLUMN IF NOT EXISTS en JSONB", () => {
    expect(instructions).toEqual([
      'ALTER TABLE "image_asset_translations" ADD COLUMN IF NOT EXISTS "faq" JSONB',
      'ALTER TABLE "image_asset_translations" ADD COLUMN IF NOT EXISTS "liens" JSONB',
    ]);
  });

  it("ne détruit, ne réécrit ni ne contraint rien", () => {
    expect(instructions.join(";\n")).not.toMatch(
      /\b(DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|TYPE|DEFAULT)\b|\bNOT\s+NULL\b/i,
    );
  });
});
