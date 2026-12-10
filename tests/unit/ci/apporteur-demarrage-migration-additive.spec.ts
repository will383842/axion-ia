/**
 * La migration `apporteur_demarrage` (DS-15, 2026-12-10) est ADDITIVE : une table neuve
 * (`apporteur_demarrage_etapes`), sans clé étrangère, aucune table ni colonne existante touchée
 * (AGENTS.md « DEUX conteneurs » : l'ancien conteneur doit continuer à tourner).
 * Liste blanche : seules les instructions sur la table neuve passent.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma", "migrations", "20261210150000_apporteur_demarrage");
const sansCommentaires = (t: string) =>
  t
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");
const sql = sansCommentaires(readFileSync(join(DOSSIER, "migration.sql"), "utf8"));
const rollback = sansCommentaires(readFileSync(join(DOSSIER, "rollback.sql"), "utf8"));
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");

const TABLE = "apporteur_demarrage_etapes";

const instructions = (t: string) =>
  t
    .split(";")
    .map((i) => i.trim())
    .filter(Boolean);

/** Colonnes de la table lues dans le CREATE TABLE : nom → { type, notNull, defaut }. */
function colonnesDuSql() {
  const corps = sql.match(
    /CREATE TABLE IF NOT EXISTS "apporteur_demarrage_etapes" \(([\s\S]*?)\n\);/,
  );
  expect(corps).not.toBeNull();
  const out = new Map<string, { type: string; notNull: boolean; defaut: string | null }>();
  for (const ligne of (corps?.[1] ?? "").split("\n")) {
    const m = ligne.trim().match(/^"([a-z_]+)"\s+([A-Z]+(?:\(\d+(?:,\s*\d+)?\))?)\s*(.*?),?$/);
    if (!m) continue;
    const [, nom = "", type = "", reste = ""] = m;
    const d = reste.match(/DEFAULT (.+?)(?:,|$)/);
    out.set(nom, { type, notNull: /NOT NULL/.test(reste), defaut: d?.[1] ?? null });
  }
  return out;
}

/** Colonnes du modèle Prisma : nom en base → { type SQL attendu, notNull, defaut }. */
function colonnesDuSchema() {
  const bloc = schema.match(/model ApporteurDemarrageEtape \{([\s\S]*?)\n\}/);
  expect(bloc).not.toBeNull();
  const out = new Map<string, { type: string; notNull: boolean; defaut: string | null }>();
  for (const ligne of (bloc?.[1] ?? "").split("\n")) {
    const l = ligne.trim();
    if (!l || l.startsWith("///") || l.startsWith("@@")) continue;
    const m = l.match(/^(\w+)\s+(String|Boolean|DateTime|Int)(\?)?\s*(.*)$/);
    if (!m) continue;
    const [, champ = "", , optionnel = "", attrs = ""] = m;
    const nom = attrs.match(/@map\("([a-z_]+)"\)/)?.[1] ?? champ;
    const nat = attrs.match(/@db\.(\w+)(?:\((\d+)\))?/);
    let type: string;
    if (nat?.[1] === "Uuid") type = "UUID";
    else if (nat?.[1] === "VarChar") type = `VARCHAR(${nat[2]})`;
    else if (nat?.[1] === "Timestamptz") type = `TIMESTAMPTZ(${nat[2]})`;
    else throw new Error(`type non géré pour ${nom}`);
    out.set(nom, {
      type,
      notNull: !optionnel,
      // `@default(uuid())` est posé par le client : aucun DEFAULT en base ; `now()` ↔ CURRENT_TIMESTAMP.
      defaut: /@default\(now\(\)\)/.test(attrs) ? "CURRENT_TIMESTAMP" : null,
    });
  }
  return out;
}

describe("migration apporteur_demarrage : additive (liste blanche)", () => {
  it("ne contient que CREATE TABLE / CREATE UNIQUE INDEX IF NOT EXISTS de la table neuve", () => {
    const liste = instructions(sql);
    for (const i of liste) {
      expect(i).toMatch(
        /^(CREATE TABLE IF NOT EXISTS "apporteur_demarrage_etapes" \(|CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_demarrage_etapes_[a-z_]+"\s+ON "apporteur_demarrage_etapes" \()/,
      );
    }
    expect(liste.filter((i) => i.startsWith("CREATE TABLE"))).toHaveLength(1);
    expect(liste).toHaveLength(2);
  });

  it("ne supprime, ne renomme, n'écrit et ne modifie rien d'existant", () => {
    for (const re of [
      /\bDROP\b/i,
      /\bDELETE\b/i,
      /\bUPDATE\b/i,
      /\bINSERT\b/i,
      /\bRENAME\b/i,
      /\bTRUNCATE\b/i,
      /\bALTER\b/i,
      /\bCREATE TYPE\b/i,
      /\bREFERENCES\b/i,
      /\bFOREIGN KEY\b/i,
      /apporteur_reseau/i,
      /demarrage_range_le/i,
    ]) {
      expect(sql).not.toMatch(re);
    }
  });

  it("borne l'étape et l'état en base, et le modèle est annoté RGPD", () => {
    expect(sql).toMatch(
      /CHECK \("etape" IN \('photo', 'page', 'carte', 'fiches', 'linkedin', 'facebook', 'google_business', 'instagram', 'tiktok', 'parcours_range'\)\)/,
    );
    expect(sql).toMatch(/CHECK \("etat" IN \('fait', 'deja', 'pas_pour_moi'\)\)/);
    expect(schema).toMatch(/rgpd: dossier-client\nmodel ApporteurDemarrageEtape \{/);
  });

  it("une seule ligne par (apporteur, étape), sans DEFAULT d'identifiant en base", () => {
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS "apporteur_demarrage_etapes_apporteur_id_etape_key"\s+ON "apporteur_demarrage_etapes" \("apporteur_id", "etape"\)/,
    );
    expect(schema).toMatch(/@@unique\(\[apporteurId, etape\]\)/);
    expect(sql).not.toMatch(/gen_random_uuid/i);
  });

  it("n'ajoute aucune colonne à ApporteurReseau (lu sans select : règle D8b)", () => {
    const bloc = schema.match(/model ApporteurReseau \{([\s\S]*?)\n\}/);
    expect(bloc?.[1]).not.toMatch(/demarrage/i);
  });
});

describe("migration apporteur_demarrage : les colonnes correspondent au schema.prisma", () => {
  it("mêmes colonnes, mêmes types, mêmes NOT NULL, mêmes défauts", () => {
    const enSql = colonnesDuSql();
    const enSchema = colonnesDuSchema();
    expect([...enSql.keys()].sort()).toEqual([...enSchema.keys()].sort());
    expect([...enSql.keys()].sort()).toEqual(["apporteur_id", "etape", "etat", "id", "maj_le"]);
    for (const [nom, col] of enSchema) expect(enSql.get(nom), nom).toEqual(col);
  });

  it("le modèle pointe sur la table de la migration", () => {
    expect(schema).toMatch(/@@map\("apporteur_demarrage_etapes"\)/);
    expect(sql).toContain(`"${TABLE}"`);
  });
});

describe("rollback.sql : sans suppression", () => {
  it("met la table de côté (RENAME) et ne supprime rien", () => {
    for (const re of [/\bDROP\b/i, /\bDELETE\b/i, /\bTRUNCATE\b/i, /\bUPDATE\b/i, /\bINSERT\b/i]) {
      expect(rollback).not.toMatch(re);
    }
    expect(rollback).toMatch(
      /ALTER TABLE IF EXISTS "apporteur_demarrage_etapes" RENAME TO "apporteur_demarrage_etapes_mise_de_cote_20261210"/,
    );
    const hors = instructions(rollback).filter(
      (i) =>
        !/^(BEGIN|COMMIT|ALTER INDEX IF EXISTS "apporteur_demarrage_etapes_[a-z_]+" RENAME TO|ALTER TABLE IF EXISTS "apporteur_demarrage_etapes" RENAME (CONSTRAINT|TO))/.test(
          i,
        ),
    );
    expect(hors).toEqual([]);
  });
});
