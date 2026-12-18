/**
 * La migration « demandes_appel_reel » (lot 1) est UNE seule migration, ADDITIVE : une table neuve sans clé
 * étrangère, onze colonnes nullables sans défaut sur team_member_demandes, trois index ordinaires et deux index
 * uniques PARTIELS au texte exact. Le test lit SA migration par son nom.
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const DOSSIER = join(RACINE, "prisma", "migrations", "20261218100000_demandes_appel_reel");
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

const PARTIEL_REMPLACE =
  'CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demande_appels_remplace_une_fois" ON "team_member_demande_appels"("remplace_id") WHERE "remplace_id" IS NOT NULL';
const PARTIEL_OPTION = `CREATE UNIQUE INDEX IF NOT EXISTS "team_member_demandes_une_option_par_siret" ON "team_member_demandes"("siret") WHERE "appel_etat" IN ('option','essai')`;

describe("migration demandes_appel_reel : additive", () => {
  const ins = instructions(lire("migration.sql"));
  const sansPartiels = ins.filter((i) => i !== PARTIEL_REMPLACE && i !== PARTIEL_OPTION);

  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });

  it("aucune instruction destructrice, clé étrangère, énumération ni CHECK (hors les deux index partiels exacts)", () => {
    for (const i of sansPartiels)
      expect(i).not.toMatch(
        /\b(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|CHECK|DO|WHERE)\b|\$\w*\$|\/\*/i,
      );
    expect(lire("migration.sql")).not.toMatch(/SET NOT NULL|DEFAULT '/i);
  });

  it("les deux index partiels sont présents, au texte exact", () => {
    expect(ins).toContain(PARTIEL_REMPLACE);
    expect(ins).toContain(PARTIEL_OPTION);
  });

  it("les onze colonnes ajoutées à team_member_demandes sont NULLABLES, sans défaut", () => {
    const ajouts = ins.filter((i) => i.startsWith("ALTER TABLE"));
    expect(ajouts).toHaveLength(11);
    for (const a of ajouts)
      expect(a).toMatch(
        /^ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS "\w+" (?:TIMESTAMPTZ\(3\)|VARCHAR\(\d+\)|SMALLINT|UUID)$/,
      );
  });

  it("les trois colonnes neuves sont exactes, l'index partiel est par siret", () => {
    for (const c of [
      '"siret_origine" VARCHAR(12)',
      '"c2_demande_at" TIMESTAMPTZ(3)',
      '"appel_pris_at" TIMESTAMPTZ(3)',
    ])
      expect(ins).toContain(`ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS ${c}`);
    expect(lire("migration.sql")).not.toContain("une_option_par_siren");
  });

  it("une table créée, six index, tout rejouable, aucun défaut texte", () => {
    const tables = ins.filter((i) => i.startsWith("CREATE TABLE"));
    expect(tables).toHaveLength(1);
    expect(tables[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "team_member_demande_appels" /);
    // Seul défaut admis : l'horodatage de déclaration.
    expect([...tables[0]!.matchAll(/DEFAULT\s+(\S+)/g)].map((m) => m[1])).toEqual([
      "CURRENT_TIMESTAMP,",
    ]);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX IF NOT EXISTS/.test(i))).toHaveLength(6);
    expect(ins.filter((i) => /^CREATE (?:UNIQUE )?INDEX(?! IF NOT EXISTS)/.test(i))).toEqual([]);
    expect(
      ins
        .filter((i) => /^(?:CREATE TABLE|ALTER TABLE)/.test(i))
        .every((i) => /IF NOT EXISTS/.test(i)),
    ).toBe(true);
    // Pas trop large : 1 table + 11 colonnes + 6 index, rien d'autre ; rien sur team_member_suivis.
    expect(ins).toHaveLength(18);
    expect(lire("migration.sql")).not.toContain("team_member_suivis");
    expect(lire("migration.sql")).not.toMatch(/"apporteur_id", ?"declare_at"/);
  });

  it("schema.prisma porte le modèle, les onze champs nullables, les annotations RGPD, aucune relation", () => {
    const d = modele("TeamMemberDemande");
    for (const c of [
      "appelJusquAt",
      "appelProlongations",
      "appelContactId",
      "appelEtat",
      "c2EnvoyeAt",
      "campagneExclueAt",
      "campagneExclueMotif",
      "campagneExcluePar",
      "siretOrigine",
      "c2DemandeAt",
      "appelPrisAt",
    ])
      expect(d).toMatch(new RegExp(`${c}\\s+\\w+\\?`));
    const a = modele("TeamMemberDemandeAppel");
    expect(a).toContain('@@map("team_member_demande_appels")');
    expect(a).toContain("/// rgpd: dossier-client");
    expect(a).not.toMatch(/@relation/);
    expect(modele("TeamMemberDemandeAppel")).toContain("remplace_une_fois");
    expect(d).toContain("une_option_par_siret");
    expect(d).not.toContain("une_option_par_siren");
    expect(schema).not.toMatch(/^enum \w*Appel/im);
  });

  it("le rollback met de côté sans rien supprimer (ni table ni colonne)", () => {
    const r = instructions(lire("rollback.sql"));
    expect(r.filter((i) => !/^(?:BEGIN|COMMIT)$/.test(i))).toEqual([
      'DROP INDEX IF EXISTS "team_member_demandes_une_option_par_siret"',
      'DROP INDEX IF EXISTS "team_member_demandes_appel_etat_appel_jusqu_at_idx"',
      'DROP INDEX IF EXISTS "apporteur_affectations_forcees_demande_id_idx"',
      'CREATE SCHEMA IF NOT EXISTS "retrait"',
      'ALTER TABLE IF EXISTS "team_member_demande_appels" SET SCHEMA "retrait"',
    ]);
    expect(r.join(";")).not.toMatch(/DROP\s+(?:TABLE|COLUMN)|DROP CONSTRAINT/i);
    expect(lire("rollback.sql")).toMatch(/INTERDIT/);
    expect(lire("rollback.sql")).toContain('SELECT count(*) FROM "team_member_demande_appels"');
    expect(lire("rollback.sql")).toContain("Les 11 colonnes");
  });
});
