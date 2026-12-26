/**
 * Migration `pages_collaborateurs_v1b` (fiche M1b) : ADDITIVE. Cinq tables neuves, aucune clé étrangère,
 * aucune énumération Postgres, aucune donnée, et UNE colonne nullable sur `calendly_events`.
 * Le rollback renomme sans rien supprimer.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { EXCLUSIONS_EXPORT_DOSSIER } from "@/lib/rgpd-dossier-client";
import { EXCEPTIONS_EFFACEMENT_DOSSIER } from "@/lib/rgpd-erase";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261207100000_pages_collaborateurs_v1b",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const TABLES = [
  "team_page_invitations",
  "team_member_demandes",
  "team_member_reglages",
  "apporteur_affectations_forcees",
  "team_page_avenants",
];
const ALTER = 'ALTER TABLE "calendly_events" ADD COLUMN IF NOT EXISTS "utm_term" VARCHAR(100)';
const INDEX_PARTIEL =
  'CREATE UNIQUE INDEX IF NOT EXISTS "team_page_avenants_un_actif_uniq" ON "team_page_avenants"("apporteur_id") WHERE "statut" IN (\'propose\', \'accepte\')';

const corpsTable = (sql: string, table: string) => {
  const m = new RegExp(`CREATE TABLE IF NOT EXISTS "${table}" \\(([\\s\\S]*?)\\n\\);`).exec(sql);
  return m?.[1] ?? "";
};
const colonnes = (sql: string, table: string) =>
  corpsTable(sql, table)
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.startsWith('"'))
    .map((l) => /^"([^"]+)"/.exec(l)![1]);
const modele = (nom: string) => {
  const i = schema.indexOf(`model ${nom} {`);
  expect(i).toBeGreaterThan(0);
  return schema.slice(schema.lastIndexOf("\n\n", i), schema.indexOf("\n}\n", i));
};

describe("migration pages_collaborateurs_v1b : additive", () => {
  it("(1) les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("(2) cinq tables, les index listés, l'index partiel mot pour mot, un seul ALTER", () => {
    const sql = lire("migration.sql");
    const ins = instructions(sql);
    const tables = ins
      .filter((i) => i.startsWith("CREATE TABLE"))
      .map((i) => /^CREATE TABLE IF NOT EXISTS "([^"]+)"/.exec(i)?.[1]);
    expect(tables).toEqual(TABLES);
    expect(ins.filter((i) => i.startsWith("ALTER"))).toEqual([ALTER]);
    expect(ins).toContain(INDEX_PARTIEL);
    for (const i of ins)
      expect(i).toMatch(
        /^(?:CREATE (?:TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS "|ALTER TABLE "calendly_events" ADD COLUMN IF NOT EXISTS "utm_term" VARCHAR\(100\)$)/,
      );
    for (const idx of [
      '"team_page_invitations_job_id_key" ON "team_page_invitations"("job_id")',
      '"team_page_invitations_apporteur_id_rang_idx" ON "team_page_invitations"("apporteur_id", "rang")',
      '"team_member_demandes_submission_id_key" ON "team_member_demandes"("submission_id")',
      '"team_member_demandes_member_id_cree_at_idx" ON "team_member_demandes"("member_id", "cree_at")',
      '"team_member_demandes_siren_idx"',
      '"team_member_demandes_apporteur_id_idx"',
      '"team_member_demandes_rappel_axion_at_idx"',
      '"team_member_demandes_presentation_id_idx"',
      '"team_member_demandes_calendly_event_id_idx"',
      '"apporteur_affectations_forcees_presentation_id_key" ON "apporteur_affectations_forcees"("presentation_id")',
      '"apporteur_affectations_forcees_apporteur_id_idx"',
      '"apporteur_affectations_forcees_siren_idx"',
      '"team_page_avenants_apporteur_id_idx"',
    ])
      expect(sql).toContain(idx);
    expect(sql).toContain('"member_id" UUID NOT NULL,');
    expect(sql).toContain('CONSTRAINT "team_member_reglages_pkey" PRIMARY KEY ("member_id")');
    expect(sql).toContain(`CHECK ("statut" IN ('propose', 'accepte', 'decline', 'retire'))`);
    expect(sql.match(/CHECK \(/g)).toHaveLength(1);
    expect(sql).toMatch(/"utm_term" VARCHAR\(100\);\s*$/);
    expect(sql).not.toMatch(/"utm_term" VARCHAR\(100\) NOT NULL/);
  });

  it("(3) aucune autre instruction interdite", () => {
    const reste = lire("migration.sql").replace(ALTER, "");
    for (const i of instructions(reste))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });

  it("le rollback renomme seulement : exactement 7 instructions, sans DROP", () => {
    const ins = instructions(lire("rollback.sql"));
    expect(ins).toEqual([
      "BEGIN",
      ...TABLES.map((t) => `ALTER TABLE IF EXISTS "${t}" RENAME TO "${t}_archive"`),
      "COMMIT",
    ]);
    expect(ins).toHaveLength(7);
    expect(lire("rollback.sql")).not.toMatch(/\bDROP\b/i);
  });

  it("(4) quatre modèles techniques motivés, un avenant dossier-client déclaré", () => {
    for (const m of [
      "TeamPageInvitation",
      "TeamMemberDemande",
      "TeamMemberReglage",
      "ApporteurAffectationForcee",
    ])
      expect(modele(m)).toMatch(/\/\/\/ rgpd: technique — \S/);
    expect(modele("TeamPageAvenant")).toContain("/// rgpd: dossier-client");
    expect(modele("TeamPageAvenant")).toContain(
      "/// Index unique PARTIEL hors schéma (migration.sql)",
    );
    // Exporté à la personne (art. 15) : jamais exclu, et réellement lu par l'export du réseau.
    expect(EXCLUSIONS_EXPORT_DOSSIER.some((e) => e.modele === "TeamPageAvenant")).toBe(false);
    expect(
      readFileSync(join(process.cwd(), "src", "lib", "rgpd-reseau-apporteur.ts"), "utf8"),
    ).toMatch(/\bteamPageAvenant\b/);
    expect(EXCEPTIONS_EFFACEMENT_DOSSIER.some((e) => e.modele === "TeamPageAvenant")).toBe(true);
  });

  it("(5) aucune colonne e-mail, téléphone, nom ou message sur demandes et invitations", () => {
    const sql = lire("migration.sql");
    for (const t of ["team_member_demandes", "team_page_invitations"]) {
      const cols = colonnes(sql, t);
      expect(cols.length).toBeGreaterThan(0);
      for (const c of cols) expect(c).not.toMatch(/email|telephone|nom|^message$/);
    }
  });

  it("(6) team_page_invitations : exactement les 9 colonnes, job_id unique", () => {
    const sql = lire("migration.sql");
    expect(colonnes(sql, "team_page_invitations")).toEqual([
      "id",
      "apporteur_id",
      "rang",
      "variante",
      "source",
      "job_id",
      "resultat",
      "enfilee_at",
      "par_id",
    ]);
    expect(sql).toContain('CREATE UNIQUE INDEX IF NOT EXISTS "team_page_invitations_job_id_key"');
  });

  it("aucune clé étrangère ; submission_id unique ; aucune colonne sur les tables voisines", () => {
    const sql = lire("migration.sql");
    expect(sql).not.toMatch(/REFERENCES|FOREIGN/i);
    expect(sql).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demandes_submission_id_key"',
    );
    expect(sql).not.toMatch(
      /"(?:apporteurs_reseau|team_members|submissions|apporteur_avenants|presentations_entreprise)"/,
    );
  });
});
