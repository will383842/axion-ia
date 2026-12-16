/**
 * La migration « socle page provisoire + affectation + suivi » est UNE seule migration, ADDITIVE et NULLABLE :
 * quatre colonnes nullables, deux tables sans clé étrangère, index. Aucune donnée touchée, aucune énumération
 * Postgres. Le test lit SA migration par son nom : l'arrivée d'une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(
  RACINE,
  "prisma",
  "migrations",
  "20261216110000_page_provisoire_affectation_suivi",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
const modele = (nom: string) => {
  const m = schema.match(new RegExp(`(?:^///.*\\n)*^model ${nom} \\{[\\s\\S]*?\\n\\}`, "m"));
  if (!m) throw new Error(`modèle ${nom} introuvable`);
  return m[0];
};
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration page provisoire + affectation + suivi : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("aucune instruction destructrice, aucune clé étrangère, aucune énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
    expect(lire("migration.sql")).not.toMatch(
      /REFERENCES|FOREIGN KEY|CREATE TYPE|DROP |SET NOT NULL/i,
    );
  });

  it("les cinq colonnes ajoutées aux tables existantes sont NULLABLES, sans défaut", () => {
    const ajouts = instructions(lire("migration.sql")).filter((i) => i.startsWith("ALTER TABLE"));
    expect(ajouts).toEqual([
      'ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "provisoire_en_ligne_at" TIMESTAMPTZ(3)',
      'ALTER TABLE "team_members" ADD COLUMN IF NOT EXISTS "provisoire_gabarit" VARCHAR(40)',
      'ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation" VARCHAR(16)',
      'ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation_at" TIMESTAMPTZ(3)',
      'ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "affectation_empreinte_email" VARCHAR(64)',
    ]);
  });

  it("deux tables créées, sept index, tout rejouable", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins.filter((i) => i.startsWith("CREATE TABLE")).map((i) => i.split(" ")[5])).toEqual([
      '"apporteur_page_provisoire_accords"',
      '"team_member_suivis"',
    ]);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/.test(i))).toHaveLength(7);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(i))).toEqual([]);
    expect(
      ins
        .filter((i) => /^(?:CREATE TABLE|ALTER TABLE)/.test(i))
        .every((i) => /IF NOT EXISTS/.test(i)),
    ).toBe(true);
  });

  it("la table de suivi ferme la liste des gestes et borne la note à 280", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain(`CHECK ("geste" IN ('joint', 'pas_joint', 'prevu'))`);
    expect(sql).toContain('"note" VARCHAR(280)');
    expect(sql).toContain('"siret" CHAR(14)');
  });

  it("schema.prisma porte les mêmes colonnes et les annotations RGPD", () => {
    expect(modele("TeamMember")).toMatch(/provisoireEnLigneAt\s+DateTime\?/);
    expect(modele("TeamMember")).toMatch(/provisoireGabarit\s+String\?/);
    expect(modele("TeamMemberDemande")).toMatch(/affectation\s+String\?/);
    expect(modele("TeamMemberDemande")).toMatch(/affectationAt\s+DateTime\?/);
    expect(modele("TeamMemberDemande")).toMatch(/affectationEmpreinteEmail\s+String\?/);
    expect(modele("TeamMemberSuivi")).toContain("/// rgpd: dossier-client");
    expect(modele("ApporteurPageProvisoireAccord")).toContain("/// rgpd: dossier-client");
    expect(modele("TeamMemberSuivi")).not.toMatch(/@relation/);
    expect(modele("ApporteurPageProvisoireAccord")).not.toMatch(/@relation/);
  });

  it("le rollback met de côté sans rien supprimer", () => {
    const ins = instructions(lire("rollback.sql"));
    expect(ins.filter((i) => !/^(?:BEGIN|COMMIT)$/.test(i))).toEqual([
      'CREATE SCHEMA IF NOT EXISTS "retrait"',
      'ALTER TABLE IF EXISTS "apporteur_page_provisoire_accords" SET SCHEMA "retrait"',
      'ALTER TABLE IF EXISTS "team_member_suivis" SET SCHEMA "retrait"',
    ]);
  });

  it("le rollback est rejouable : le repli par renommage couvre chaque clé primaire et chaque index", () => {
    const rollback = lire("rollback.sql");
    const migration = lire("migration.sql");
    const noms = [
      ...migration.matchAll(/CONSTRAINT "([^"]+_pkey)"/g),
      ...migration.matchAll(
        /CREATE (?:UNIQUE )?INDEX IF NOT EXISTS "([^"]+)" ON "(?:apporteur_page_provisoire_accords|team_member_suivis)"/g,
      ),
    ].map((m) => m[1]);
    expect(noms.length).toBeGreaterThanOrEqual(7);
    for (const nom of noms) expect(rollback).toContain(`ALTER INDEX "${nom}" RENAME TO`);
    expect(rollback).toMatch(/Ne pas relancer `migrate deploy`/);
  });
});
