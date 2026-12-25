/**
 * La migration `emails_manuels_projet` (parcours E1) est ADDITIVE : une colonne nullable, une
 * contrainte (clé composée comme `documents_projet`), un index. Aucune valeur d'énumération, aucune
 * donnée existante touchée, et le retour arrière ne supprime AUCUNE donnée (renommage de colonne).
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261225100000_emails_manuels_projet");
const sansCommentaires = (f: string): string =>
  readFileSync(join(DOSSIER, f), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

describe("migration emails_manuels_projet : additive", () => {
  it("migration.sql et rollback.sql existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("ajoute projet_id nullable, la clé composée (projet_id, client_id) en RESTRICT, et un index", () => {
    const sql = sansCommentaires("migration.sql");
    expect(sql).toMatch(/ALTER TABLE "emails_manuels" ADD COLUMN "projet_id" UUID;/);
    expect(sql).toMatch(
      /FOREIGN KEY \("projet_id", "client_id"\) REFERENCES "projets"\("id", "client_id"\)\s+ON DELETE RESTRICT/,
    );
    expect(sql).toMatch(/CREATE INDEX "emails_manuels_projet_idx"/);
  });
  it("ne supprime, ne réécrit ni ne type rien d'existant, et n'ajoute aucune valeur d'énumération", () => {
    const sql = sansCommentaires("migration.sql");
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\s+FROM\b/i,
      /(?<!ON )\bUPDATE\s+"?\w+"?\s+SET\b/i,
      /\bINSERT\b/i,
      /\bRENAME\b/i,
      /\bTRUNCATE\b/i,
      /\bALTER TYPE\b/i,
      /\bCREATE TYPE\b/i,
      /\bALTER COLUMN\b/i,
    ]) {
      expect(sql).not.toMatch(re);
    }
  });
  it("le retour arrière ne détruit aucune donnée : pas de DROP COLUMN, pas de DROP TABLE, pas de DELETE", () => {
    const sql = sansCommentaires("rollback.sql");
    expect(sql).not.toMatch(/DROP\s+(COLUMN|TABLE|SCHEMA)/i);
    expect(sql).not.toMatch(/\bDELETE\b|\bTRUNCATE\b/i);
    expect(sql).toMatch(/RENAME COLUMN "projet_id"/);
  });
  it("le schéma Prisma porte projetId, nullable, et l'index", () => {
    const m = /model EmailManuel \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(m).toMatch(/projetId\s+String\?\s+@map\("projet_id"\) @db\.Uuid/);
    expect(m).toMatch(/map: "emails_manuels_projet_idx"/);
  });
  it("aucune énumération Postgres ajoutée : statut et entite_type restent du texte", () => {
    const m = /model EmailManuel \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    expect(m).toMatch(/statut\s+String\s+@default\("brouillon"\) @db\.VarChar\(20\)/);
    expect(m).toMatch(/entiteType\s+String\s+@map\("entite_type"\) @db\.VarChar\(30\)/);
  });
});
