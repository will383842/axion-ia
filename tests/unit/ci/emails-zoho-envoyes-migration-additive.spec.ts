/**
 * La migration `emails_zoho_envoyes` (2026-12) est ADDITIVE : une table neuve, rien d'existant
 * touché (AGENTS.md « DEUX conteneurs » : l'ancien conteneur, qui ignore la table, doit continuer
 * à tourner).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261204090000_emails_zoho_envoyes");
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

describe("migration emails_zoho_envoyes : additive", () => {
  it("ne contient que CREATE TABLE et CREATE INDEX de la table neuve", () => {
    const instructions = sql
      .split(";")
      .map((i) => i.trim())
      .filter(Boolean);
    for (const i of instructions) {
      expect(i).toMatch(
        /^(CREATE TABLE "emails_zoho_envoyes"|CREATE (UNIQUE )?INDEX "emails_zoho_envoyes_)/,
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
    ]) {
      expect(sql).not.toMatch(re);
    }
  });

  it("l'unicité (message, destinataire) fonde l'idempotence ; le modèle est annoté RGPD", () => {
    expect(sql).toMatch(/CREATE UNIQUE INDEX "emails_zoho_envoyes_message_destinataire_key"/);
    expect(schema).toMatch(/rgpd: dossier-client\nmodel EmailZohoEnvoye \{/);
  });
});
