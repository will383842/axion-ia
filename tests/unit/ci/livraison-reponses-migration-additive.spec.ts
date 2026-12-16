/**
 * La migration `livraison_reponses` (lot L4a, 2026-12) est ADDITIVE : quatre colonnes nullables
 * sur `submission_replies`, rien d'existant touché (AGENTS.md « DEUX conteneurs » : l'ancien
 * conteneur, qui ignore ces colonnes, doit continuer à tourner).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261211100000_livraison_reponses");
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

describe("migration livraison_reponses : additive", () => {
  it("n'ajoute que quatre colonnes nullables, sans défaut ni NOT NULL", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(4);
    for (const re of [/\bNOT NULL\b/i, /\bDEFAULT\b/i, /\bCONSTRAINT\b/i, /\bCREATE TYPE\b/i]) {
      expect(sql).not.toMatch(re);
    }
    expect(sql.match(/ALTER TABLE/g)).toHaveLength(1);
    expect(sql).toMatch(/ALTER TABLE "submission_replies"/);
  });

  it("ne supprime, ne renomme et n'écrit rien", () => {
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\b/i,
      /\bUPDATE\b/i,
      /\bINSERT\b/i,
      /\bRENAME\b/i,
      /\bTRUNCATE\b/i,
      /\bALTER COLUMN\b/i,
    ]) {
      expect(sql).not.toMatch(re);
    }
  });

  it("le modèle porte les quatre champs optionnels et la classification RGPD", () => {
    const m = schema.match(/\/\/\/ rgpd:[^\n]*\nmodel SubmissionReply \{[\s\S]*?\n\}/);
    expect(m).not.toBeNull();
    for (const c of [
      "livraison_evenement",
      "livraison_le",
      "livraison_motif",
      "alerte_livraison_le",
    ]) {
      expect(m![0]).toMatch(new RegExp(`@map\\("${c}"\\)`));
    }
    expect(m![0]).toMatch(/livraisonEvenement\s+String\?/);
  });
});
