/**
 * La migration `reponses_entrantes_contact` (lot L5a, 2026-12) est ADDITIVE : sept colonnes
 * nullables sur `submission_inbound_replies`, rien d'existant touché (AGENTS.md « DEUX
 * conteneurs » : l'ancien conteneur, qui ignore ces colonnes, doit continuer à tourner).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261211120000_reponses_entrantes_contact",
);
const sql = readFileSync(join(DOSSIER, "migration.sql"), "utf8")
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

describe("migration reponses_entrantes_contact : additive", () => {
  it("n'ajoute que sept colonnes nullables, sans défaut, contrainte ni clé étrangère", () => {
    expect(sql.match(/ADD COLUMN IF NOT EXISTS/g)).toHaveLength(7);
    for (const re of [
      /\bNOT NULL\b/i,
      /\bDEFAULT\b/i,
      /\bCONSTRAINT\b/i,
      /\bCREATE TYPE\b/i,
      /\bREFERENCES\b/i,
    ]) {
      expect(sql).not.toMatch(re);
    }
    expect(sql.match(/ALTER TABLE/g)).toHaveLength(1);
    expect(sql).toMatch(/ALTER TABLE "submission_inbound_replies"/);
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

  it("le modèle porte les sept champs optionnels avec le bon @map", () => {
    const m = schema.match(/model SubmissionInboundReply \{[\s\S]*?\n\}/);
    expect(m).not.toBeNull();
    const champs: Array<[string, string]> = [
      ["corpsChiffre", "corps_chiffre"],
      ["origine", ""],
      ["rattachement", ""],
      ["reponseAId", "reponse_a_id"],
      ["inReplyTo", "in_reply_to"],
      ["piecesJointes", "pieces_jointes"],
      ["notifieLe", "notifie_le"],
    ];
    for (const [champ, colonne] of champs) {
      const ligne = m![0].split("\n").find((l) => new RegExp(`^\\s*${champ}\\s`).test(l));
      expect(ligne, champ).toBeDefined();
      expect(ligne).toMatch(new RegExp(`^\\s*${champ}\\s+\\w+\\?`));
      if (colonne) expect(ligne).toContain(`@map("${colonne}")`);
    }
    for (const c of [
      "corps_chiffre",
      "origine",
      "rattachement",
      "reponse_a_id",
      "in_reply_to",
      "pieces_jointes",
      "notifie_le",
    ]) {
      expect(sql).toContain(`"${c}"`);
    }
  });
});
