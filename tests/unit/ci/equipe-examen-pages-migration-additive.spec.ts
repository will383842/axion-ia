/**
 * Migration `equipe_examen_pages` (fiche RED-4b) : ADDITIVE. Deux tables neuves, deux clés étrangères
 * (vers `team_members`, puis vers `team_page_examens`) écrites dans le `CREATE TABLE`, aucune donnée.
 * Le rollback renomme sans rien supprimer.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = join(process.cwd(), "prisma", "migrations");
const NOM = "20261207120000_equipe_examen_pages";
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

const TABLES = ["team_page_examens", "team_page_avis"];
const CLE_MEMBRE = 'REFERENCES "team_members"("id") ON DELETE CASCADE';
const CLE_EXAMEN = 'REFERENCES "team_page_examens"("id") ON DELETE CASCADE';

describe("migration equipe_examen_pages : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("horodatage bien formé, postérieur aux migrations M1a et M1b (ordre stable)", () => {
    expect(NOM).toMatch(/^\d{14}_/);
    // Valeurs fixes : ce test ne dépend pas des migrations fusionnées plus tard.
    for (const precedente of ["20261207090000", "20261207100000"])
      expect(NOM.slice(0, 14) > precedente).toBe(true);
    const dossiers = readdirSync(RACINE);
    for (const prefixe of ["20261207090000", "20261207100000"])
      expect(dossiers.some((d) => d.startsWith(`${prefixe}_`))).toBe(true);
  });
  it("seulement des CREATE TABLE / CREATE (UNIQUE) INDEX IF NOT EXISTS, deux tables", () => {
    const ins = instructions(lire("migration.sql"));
    for (const i of ins) expect(i).toMatch(/^CREATE (?:TABLE|INDEX|UNIQUE INDEX) IF NOT EXISTS "/);
    const tables = ins
      .filter((i) => i.startsWith("CREATE TABLE"))
      .map((i) => /^CREATE TABLE IF NOT EXISTS "([^"]+)"/.exec(i)?.[1]);
    expect(tables).toEqual(TABLES);
  });
  it("deux clés étrangères exactement, en cascade, dans les CREATE TABLE", () => {
    const sql = lire("migration.sql");
    expect(sql.split(CLE_MEMBRE)).toHaveLength(2);
    expect(sql.split(CLE_EXAMEN)).toHaveLength(2);
    const reste = sql.split(CLE_MEMBRE).join("").split(CLE_EXAMEN).join("");
    for (const i of instructions(reste))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|GRANT|REVOKE|COPY|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b|\$\w*\$|\/\*/i,
      );
  });
  it("aucune colonne ajoutée à team_members ni à apporteurs_reseau", () => {
    const sql = lire("migration.sql").split(CLE_MEMBRE).join("");
    expect(sql).not.toMatch(/"team_members"/);
    expect(sql).not.toMatch(/"apporteurs_reseau"/);
  });
  it("le rollback renomme seulement (rien n'est supprimé)", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      ...TABLES.map((t) => `ALTER TABLE IF EXISTS "${t}" RENAME TO "${t}_archive"`),
      "COMMIT",
    ]);
  });
  it("les listes fermées sont posées, la cause reste ouverte", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain(`CHECK ("etat" IN ('en_attente', 'en_cours', 'termine', 'eteint'))`);
    expect(sql).toContain(
      `CHECK ("verdict" IS NULL OR "verdict" IN ('prete', 'a_refaire', 'bloquee', 'non_rendu'))`,
    );
    expect(sql).not.toMatch(/CHECK \("cause"/);
  });
  it("les index prévus sont posés", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain(
      `CREATE INDEX IF NOT EXISTS "team_page_examens_member_id_cree_le_idx" ON "team_page_examens"("member_id", "cree_le")`,
    );
    expect(sql).toContain(
      `CREATE INDEX IF NOT EXISTS "team_page_examens_etat_idx" ON "team_page_examens"("etat")`,
    );
    expect(sql).toContain(
      `CREATE INDEX IF NOT EXISTS "team_page_avis_examen_id_tour_idx" ON "team_page_avis"("examen_id", "tour")`,
    );
  });
});
