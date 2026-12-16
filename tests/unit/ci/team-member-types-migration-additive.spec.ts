/**
 * La migration `team_member_types` (lot L1 du plan F1·F2·F3) est ADDITIVE : une table, un index unique,
 * l'amorçage des 6 catégories en `INSERT … ON CONFLICT DO NOTHING`. Aucun DROP, aucun DELETE, aucune
 * colonne existante touchée. Le test lit SA migration par son nom.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { TEAM_CATEGORIES } from "@/lib/equipe/donnees/categories";

const RACINE = process.cwd();
const NOM = "20261208120000_team_member_types";
const DOSSIER = join(RACINE, "prisma", "migrations", NOM);
const sql = () => readFileSync(join(DOSSIER, "migration.sql"), "utf8");
const code = () =>
  sql()
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

describe("migration team_member_types : additive", () => {
  it("migration.sql et rollback.sql existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("horodatage postérieur à toute autre migration déjà sur main", () => {
    const autres = readdirSync(join(RACINE, "prisma", "migrations"))
      .filter((d) => /^\d{14}_/.test(d) && d !== NOM)
      .map((d) => d.slice(0, 14));
    // Le test ne rougit pas à l'arrivée d'une migration plus récente : il refuse seulement
    // un nom antérieur à la dernière migration connue à l'écriture (20261208090000).
    expect(NOM.slice(0, 14) > "20261208090000").toBe(true);
    expect(autres.length).toBeGreaterThan(0);
  });

  it("ni DROP, ni DELETE, ni TRUNCATE, ni RENAME, ni ALTER sur une table existante", () => {
    const c = code().replace(/ON DELETE/gi, "");
    expect(c).not.toMatch(/\bDROP\b/i);
    expect(c).not.toMatch(/\bDELETE\b/i);
    expect(c).not.toMatch(/\bTRUNCATE\b/i);
    expect(c).not.toMatch(/\bRENAME\b/i);
    expect(c).not.toMatch(/\bALTER\s+TABLE\b/i);
    expect(c).not.toMatch(/\bUPDATE\b/i);
    expect(c).not.toMatch(/\bCREATE\s+TYPE\b/i);
  });

  it("crée la table team_member_types avec les 14 colonnes du plan", () => {
    const c = code();
    expect(c).toMatch(/CREATE TABLE IF NOT EXISTS "team_member_types"/);
    for (const col of [
      "slug",
      "hub_slug",
      "libelle_interne",
      "libelle_public",
      "titre_hub",
      "phrase_hub",
      "faq",
      "jeton_couleur",
      "forme",
      "ordre",
      "actif",
      "created_at",
      "updated_at",
      "updated_by_admin_id",
    ]) {
      expect(c, col).toContain(`"${col}"`);
    }
    expect(c).toMatch(/PRIMARY KEY \("slug"\)/);
    expect(c).toMatch(/UNIQUE INDEX IF NOT EXISTS[^;]*"team_member_types"\("hub_slug"\)/);
  });

  it("aucune clé étrangère : TeamMember.category reste une chaîne libre", () => {
    expect(code()).not.toMatch(/REFERENCES/i);
  });

  it("amorce les 6 catégories de TEAM_CATEGORIES, sans écraser (ON CONFLICT DO NOTHING)", () => {
    const c = code();
    expect(c).toMatch(/INSERT INTO "team_member_types"/);
    expect(c).toMatch(/ON CONFLICT[^;]*DO NOTHING/i);
    for (const cat of TEAM_CATEGORIES) {
      expect(c, cat.slug).toContain(`'${cat.slug}'`);
    }
  });

  it("apporteur → hub « mise-en-relation », titre et 3 Q/R de la maquette v8", () => {
    const c = code();
    expect(c).toContain("'mise-en-relation'");
    expect(c).toContain("Mise en relation");
    expect(c).toContain("Les collaborateurs d’Axion-IA.com qui vous mettent en relation");
    expect(c).toContain("Que fait un collaborateur ?");
    expect(c).toContain("Qui réalise la mission ?");
    expect(c).toContain("Comment être mis en relation ?");
  });

  it("vocabulaire : jamais « réseau », « gratuit », prix, ni Axion-IA sans .com", () => {
    const c = code();
    expect(c).not.toMatch(/réseau|reseau/i);
    expect(c).not.toMatch(/gratuit/i);
    expect(c).not.toMatch(/\d\s?(€|%)/);
    expect(c).not.toMatch(/Grenoble/i);
    expect(c).not.toMatch(/Axion-IA(?!\.com)/);
  });

  it("rollback : met la table de côté sans rien supprimer", () => {
    const r = readFileSync(join(DOSSIER, "rollback.sql"), "utf8");
    expect(r).toMatch(/RENAME TO "team_member_types_archive"/);
    expect(r).not.toMatch(/\bDROP\b/i);
  });
});
