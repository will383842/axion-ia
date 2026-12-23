/**
 * La migration `team_members_page_apporteur` (lot 39, PR 2) est ADDITIVE (AGENTS.md « DEUX conteneurs ») :
 * neuf ADD COLUMN IF NOT EXISTS, nullables ou avec défaut constant ; aucun DROP, UPDATE, DELETE, RENAME,
 * aucune énumération ; le schéma Prisma porte les mêmes colonnes ; pas de colonne LinkedIn.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261202170000_team_members_page_apporteur",
);
const COLONNES = [
  "page_clause_accord_at",
  "page_clause_accord_version",
  "photo_etat",
  "photo_validee_at",
  "photo_validee_par_admin_id",
  "photo_refus_motif",
  "afficher_ville",
  "photo_effacee_at",
  "effacement_prevu_at",
];
const instructions = (sql: string): string[] =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter((i) => i !== "");

describe("migration team_members_page_apporteur : additive", () => {
  const instr = instructions(readFileSync(join(DOSSIER, "migration.sql"), "utf8"));
  it("ne contient que des ADD COLUMN IF NOT EXISTS sur team_members", () => {
    expect(instr).toHaveLength(COLONNES.length);
    for (const i of instr)
      expect(i).toMatch(/^ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "[a-z_]+" /);
    for (const c of COLONNES) expect(instr.some((i) => i.includes(`"${c}" `))).toBe(true);
  });
  it("chaque colonne est nullable ou porte un défaut", () => {
    for (const i of instr) expect(i.includes("NOT NULL") ? i.includes("DEFAULT") : true).toBe(true);
  });
  it("ne supprime, ne renomme, n'écrit rien et ne crée aucune énumération", () => {
    const sql = instr.join(";");
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\b/i,
      /\bUPDATE\b/i,
      /\bINSERT\b/i,
      /\bRENAME\b/i,
      /\bTRUNCATE\b/i,
      /\bTYPE\b/i,
    ])
      expect(sql).not.toMatch(re);
    expect(sql).not.toMatch(/linkedin/i);
  });
  it("rollback.sql ne supprime aucune donnée", () => {
    const sql = readFileSync(join(DOSSIER, "rollback.sql"), "utf8");
    expect(sql).not.toMatch(/\b(DROP|DELETE|UPDATE|TRUNCATE)\b/i);
  });
  it("le schéma Prisma porte les neuf colonnes", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const m = /model TeamMember \{[\s\S]*?\n\}/.exec(schema)?.[0] ?? "";
    for (const c of COLONNES) expect(m).toContain(`@map("${c}")`);
  });
});
