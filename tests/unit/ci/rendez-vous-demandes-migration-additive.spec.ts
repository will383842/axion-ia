/**
 * La migration `rendez_vous_demandes` est ADDITIVE : une table nouvelle, un index unique, aucune clé
 * étrangère ni énumération. Horodatage postérieur à la dernière migration d'avant elle. Le test lit SA
 * migration par son nom : une migration plus récente ne le fait pas rougir.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
const NOM = "20261220160000_rendez_vous_demandes";
const DOSSIER = join(RACINE, "prisma", "migrations", NOM);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
const instructions = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map((i) => i.replace(/\s+/g, " ").trim())
    .filter(Boolean);

describe("migration rendez_vous_demandes : additive", () => {
  it("les deux fichiers existent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
  });
  it("horodatage postérieur à toute autre migration déjà présente avant elle", () => {
    const autres = readdirSync(join(RACINE, "prisma", "migrations")).filter((d) =>
      /^\d{14}_/.test(d),
    );
    const precedentes = autres.filter((d) => d !== NOM && d < NOM);
    expect(precedentes.length).toBeGreaterThan(0);
    expect(autres.includes("20261220100000_admin_codes_secours")).toBe(true);
    expect(NOM > "20261220100000_admin_codes_secours").toBe(true);
  });
  it("un CREATE TABLE et un index unique, rien d'autre", () => {
    const ins = instructions(lire("migration.sql"));
    expect(ins).toHaveLength(2);
    expect(ins[0]).toMatch(/^CREATE TABLE IF NOT EXISTS "rendez_vous_demandes" \(/);
    expect(ins[1]).toBe(
      'CREATE UNIQUE INDEX IF NOT EXISTS "rendez_vous_demandes_event_uri_key" ON "rendez_vous_demandes"("event_uri")',
    );
  });
  it("aucun DROP, ALTER, UPDATE, DELETE, clé étrangère ni énumération", () => {
    for (const i of instructions(lire("migration.sql")))
      expect(i).not.toMatch(
        /\b(?:DROP|ALTER|UPDATE|DELETE|TRUNCATE|INSERT|RENAME|REFERENCES|FOREIGN|TYPE|ENUM|DO)\b/i,
      );
  });
  it("les colonnes sont facultatives ; les deux textes sont des colonnes chiffrées (TEXT)", () => {
    const sql = lire("migration.sql");
    expect(sql).toContain('"event_uri" VARCHAR(255) NOT NULL');
    expect(sql).toContain('"entreprise_chiffree" TEXT,');
    expect(sql).toContain('"un_mot_chiffre" TEXT,');
    expect(sql).toContain('"porte" VARCHAR(24),');
  });
  it("le modèle Prisma suit la migration et porte l'annotation RGPD du dossier client", () => {
    const m = schema.match(/(?:^\/\/\/.*\n)*^model RendezVousDemande \{[\s\S]*?\n\}/m);
    expect(m).not.toBeNull();
    expect(m![0]).toContain("/// rgpd: dossier-client");
    expect(m![0]).toContain('@@map("rendez_vous_demandes")');
    expect(m![0]).not.toMatch(/@relation/);
  });
  it("le retour arrière ne supprime que la table nouvelle", () => {
    expect(instructions(lire("rollback.sql"))).toEqual([
      "BEGIN",
      'DROP TABLE IF EXISTS "rendez_vous_demandes"',
      "COMMIT",
    ]);
  });
});
