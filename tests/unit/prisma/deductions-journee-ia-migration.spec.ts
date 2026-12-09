/**
 * Migration `deductions_journee_ia` : STRICTEMENT additive (compatibilité des deux conteneurs, AGENTS.md),
 * contraintes et index unique partiel « une seule fois par journée » présents.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const SQL = readFileSync(
  join(RACINE, "prisma/migrations/20261209150000_deductions_journee_ia/migration.sql"),
  "utf8",
);
const SCHEMA = readFileSync(join(RACINE, "prisma/schema.prisma"), "utf8");
const CODE = SQL.replace(/--[^\n]*/g, "");

describe("migration deductions_journee_ia", () => {
  it("ne crée que la table neuve, ses index et ses clés étrangères", () => {
    const instructions = CODE.split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    expect(instructions.map((i) => i.split(/\s+/).slice(0, 2).join(" "))).toEqual([
      "CREATE TABLE",
      "CREATE INDEX",
      "CREATE INDEX",
      "CREATE UNIQUE",
      "ALTER TABLE",
      "ALTER TABLE",
    ]);
    for (const i of instructions.filter((x) => x.startsWith("ALTER TABLE"))) {
      expect(i).toMatch(/^ALTER TABLE "deductions_journee_ia" ADD CONSTRAINT/);
    }
  });
  it("aucun UPDATE, DELETE, DROP, TRUNCATE, INSERT ni énumération Postgres", () => {
    const instructions = CODE.split(";")
      .map((i) => i.trim())
      .filter(Boolean);
    for (const i of instructions)
      expect(i).not.toMatch(/^(UPDATE|DELETE|DROP|TRUNCATE|INSERT|CREATE\s+TYPE)\b/i);
  });
  it("pose les trois CHECK demandés", () => {
    expect(CODE).toMatch(
      /"statut" IN \('proposee', 'modifiee', 'retiree', 'acquise', 'remplacee', 'reprise'\)/,
    );
    expect(CODE).toMatch(/"montant_retenu_cents" >= 0/);
    expect(CODE).toMatch(/"montant_retenu_cents" <= "base_mise_en_place_cents"/);
  });
  it("pose l'index unique PARTIEL sur la journée acquise et non archivée", () => {
    expect(CODE).toMatch(
      /CREATE UNIQUE INDEX "deductions_journee_ia_une_acquise_par_journee_key"\s+ON "deductions_journee_ia"\("journee_devis_id"\)\s+WHERE "statut" = 'acquise' AND "archive_le" IS NULL/,
    );
  });
  it("les clés étrangères restreignent la suppression (une pièce ne disparaît pas)", () => {
    expect(CODE.match(/ON DELETE RESTRICT/g)?.length).toBe(2);
  });
  it("le modèle Prisma porte la même table et les mêmes colonnes clés", () => {
    expect(SCHEMA).toMatch(/model DeductionJourneeIa \{/);
    expect(SCHEMA).toMatch(/@@map\("deductions_journee_ia"\)/);
    for (const col of [
      "devis_id",
      "journee_devis_id",
      "montant_retenu_cents",
      "base_mise_en_place_cents",
      "archive_le",
    ]) {
      expect(SCHEMA).toContain(`"${col}"`);
    }
  });
});
