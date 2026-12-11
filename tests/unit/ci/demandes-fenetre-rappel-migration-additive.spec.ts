/**
 * Migration `demandes_fenetre_rappel` (fiche DEM-1b) : ADDITIVE. Cinq colonnes nullables sur
 * `team_member_demandes`, deux index, rien d'autre. Le rollback ne supprime rien.
 * Aucun test d'horodatage « dernière migration » : une migration plus récente ne doit pas le faire rougir.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const NOM = "20261207150000_demandes_fenetre_rappel";
const DOSSIER = join(RACINE, NOM);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

const COLONNES = [
  '"fenetre_rappel_fin_at" TIMESTAMPTZ(3)',
  '"rappel_personne_at" TIMESTAMPTZ(3)',
  '"reprise_at" TIMESTAMPTZ(3)',
  '"reprise_motif" VARCHAR(20)',
  '"reprise_par" VARCHAR(64)',
];

describe("migration demandes_fenetre_rappel : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("horodatage postérieur à la migration des pages V1b (la table existe avant)", () => {
    expect(readdirSync(RACINE)).toContain("20261207100000_pages_collaborateurs_v1b");
    expect(NOM.slice(0, 14) > "20261207100000").toBe(true);
  });
  it("exactement cinq ADD COLUMN IF NOT EXISTS nullables, dans l'ordre", () => {
    const ins = instructions(lire("migration.sql")).filter((i) => i.startsWith("ALTER"));
    expect(ins).toEqual(
      COLONNES.map((c) => `ALTER TABLE "team_member_demandes" ADD COLUMN IF NOT EXISTS ${c}`),
    );
  });
  it("exactement deux CREATE INDEX IF NOT EXISTS sur team_member_demandes", () => {
    const ins = instructions(lire("migration.sql")).filter((i) => i.startsWith("CREATE"));
    expect(ins).toEqual([
      'CREATE INDEX IF NOT EXISTS "team_member_demandes_fenetre_rappel_fin_at_idx" ON "team_member_demandes"("fenetre_rappel_fin_at")',
      'CREATE INDEX IF NOT EXISTS "team_member_demandes_reprise_at_idx" ON "team_member_demandes"("reprise_at")',
    ]);
    expect(instructions(lire("migration.sql"))).toHaveLength(7);
  });
  it("aucun DROP, UPDATE, DELETE, clé étrangère, énumération, NOT NULL ni DEFAULT", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|REFERENCES|FOREIGN|TYPE|ENUM|NOT NULL|DEFAULT|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("le rollback ne contient aucune instruction", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([]);
  });
  it("le schéma Prisma porte les cinq colonnes et les deux index", () => {
    const s = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const bloc = /model TeamMemberDemande \{[\s\S]*?\n\}/.exec(s)?.[0] ?? "";
    for (const c of [
      "fenetre_rappel_fin_at",
      "rappel_personne_at",
      "reprise_at",
      "reprise_motif",
      "reprise_par",
    ])
      expect(bloc).toContain(`@map("${c}")`);
    expect(bloc).toContain("@@index([fenetreRappelFinAt])");
    expect(bloc).toContain("@@index([repriseAt])");
  });
});
