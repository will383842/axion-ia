/**
 * La migration `emails_manuels_projet_origine` est ADDITIVE : deux colonnes nullables sans valeur par
 * défaut, une clé composée (comme `documents_projet`), un CHECK et un index. Aucune valeur
 * d'énumération, aucune donnée existante touchée, et le retour arrière ne détruit AUCUNE donnée.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MIGRATIONS = join(process.cwd(), "prisma", "migrations");
const NOM = "20261226100000_emails_manuels_projet_origine";
const DOSSIER = join(MIGRATIONS, NOM);
const sansCommentaires = (f: string): string =>
  readFileSync(join(DOSSIER, f), "utf8")
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const modele = /model EmailManuel \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";

describe("migration emails_manuels_projet_origine : additive", () => {
  it("migration.sql et rollback.sql existent, après la dernière migration d'avant le chantier", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
    const noms = readdirSync(MIGRATIONS);
    expect(noms).toContain("20261224170000_geo_panel_marque_et_faits");
    expect(NOM > "20261224170000_geo_panel_marque_et_faits").toBe(true);
  });

  it("ne fait que les cinq instructions additives attendues", () => {
    const instructions = sansCommentaires("migration.sql")
      .split(";")
      .map((i) => i.replace(/\s+/g, " ").trim())
      .filter((i) => i !== "");
    expect(instructions).toEqual([
      'ALTER TABLE "emails_manuels" ADD COLUMN "projet_id" UUID',
      'ALTER TABLE "emails_manuels" ADD COLUMN "origine_adresse" VARCHAR(200)',
      'ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_a_un_client" CHECK ("projet_id" IS NULL OR "client_id" IS NOT NULL)',
      'ALTER TABLE "emails_manuels" ADD CONSTRAINT "emails_manuels_projet_meme_client" FOREIGN KEY ("projet_id", "client_id") REFERENCES "projets"("id", "client_id") ON DELETE RESTRICT ON UPDATE CASCADE DEFERRABLE INITIALLY IMMEDIATE',
      'CREATE INDEX "emails_manuels_projet_idx" ON "emails_manuels"("projet_id", "cree_le" DESC)',
    ]);
  });

  it("le retour arrière ne détruit aucune donnée : renommage, ni DROP COLUMN ni DELETE", () => {
    const sql = sansCommentaires("rollback.sql");
    expect(sql).not.toMatch(/DROP\s+(COLUMN|TABLE|SCHEMA)/i);
    expect(sql).not.toMatch(/\bDELETE\b|\bTRUNCATE\b|\bUPDATE\b/i);
    expect(sql).toMatch(/RENAME COLUMN "projet_id" TO/);
    expect(sql).toMatch(/RENAME COLUMN "origine_adresse" TO/);
  });

  it("le schéma Prisma porte les deux colonnes nullables et l'index", () => {
    expect(modele).toMatch(/projetId\s+String\?\s+@map\("projet_id"\) @db\.Uuid/);
    expect(modele).toMatch(
      /origineAdresse\s+String\?\s+@map\("origine_adresse"\) @db\.VarChar\(200\)/,
    );
    expect(modele).toMatch(/map: "emails_manuels_projet_idx"/);
  });
});
