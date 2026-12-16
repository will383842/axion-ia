/**
 * PILOTAGE SEO V2, PR L6 — la migration de la réservation des dépenses de l'équipe SEO est
 * ADDITIVE : UNE table neuve, aucune clé étrangère, aucune énumération, aucun DROP / DELETE /
 * UPDATE / INSERT / ALTER ; tout est rejouable (IF NOT EXISTS).
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261216120000_seo_equipe_depenses";
const sqlBrut = readFileSync(
  path.join(process.cwd(), "prisma", "migrations", NOM, "migration.sql"),
  "utf8",
);
const schema = readFileSync(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const sansCommentaires = (sql: string): string => sql.replace(/--.*$/gm, "");

const TABLES = ["seo_equipe_depenses"];
const INDEX = [
  "seo_equipe_depenses_cle_idem_key",
  "seo_equipe_depenses_reserve_le_idx",
  "seo_equipe_depenses_semaine_compte_idx",
];

function fautes(brut: string): string[] {
  const sql = sansCommentaires(brut);
  const out: string[] = [];
  if (/\b(DROP|DELETE|UPDATE|TRUNCATE|INSERT|CREATE\s+TYPE|CREATE\s+TRIGGER|ALTER)\b/i.test(sql))
    out.push("instruction interdite");
  if (/\bREFERENCES\b|\bFOREIGN\s+KEY\b/i.test(sql)) out.push("clé étrangère");
  const tables = [...sql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi)]
    .map((m) => m[1])
    .sort();
  if (JSON.stringify(tables) !== JSON.stringify(TABLES)) out.push(`tables : ${tables}`);
  const index = [
    ...sql.matchAll(/CREATE\s+(?:UNIQUE\s+)?INDEX\s+(?:IF\s+NOT\s+EXISTS\s+)?"?(\w+)"?/gi),
  ]
    .map((m) => m[1])
    .sort();
  if (JSON.stringify(index) !== JSON.stringify(INDEX)) out.push(`index : ${index}`);
  if (/CREATE\s+(TABLE|INDEX|UNIQUE\s+INDEX)\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql))
    out.push("non rejouable");
  return out;
}

describe("pilotage SEO V2 L6 — migration seo_equipe_depenses additive", () => {
  it("est additive : 1 table, 3 index, rien d'autre", () => expect(fautes(sqlBrut)).toEqual([]));

  it.each([
    ["un DROP", `${sqlBrut}\nDROP TABLE "clients";`],
    ["un ALTER", `${sqlBrut}\nALTER TABLE "seo_equipe_depenses" ADD COLUMN "x" TEXT;`],
    ["un UPDATE", `${sqlBrut}\nUPDATE "seo_equipe_depenses" SET "cout_usd" = 0;`],
    ["un INSERT", `${sqlBrut}\nINSERT INTO "seo_equipe_depenses" ("id") VALUES ('x');`],
    [
      "une clé étrangère",
      `${sqlBrut}\nCREATE TABLE IF NOT EXISTS "x" ("a" INT REFERENCES "y"("a"));`,
    ],
    ["une énumération", `${sqlBrut}\nCREATE TYPE "etat" AS ENUM ('a');`],
    ["une table non rejouable", sqlBrut.replace("CREATE TABLE IF NOT EXISTS", "CREATE TABLE")],
    ["un index non rejouable", sqlBrut.replace("CREATE INDEX IF NOT EXISTS", "CREATE INDEX")],
    ["une table de trop", `${sqlBrut}\nCREATE TABLE IF NOT EXISTS "autre" ("id" INT);`],
  ])("contre-témoin : %s fait rougir", (_n, texte) => {
    expect(fautes(texte).length).toBeGreaterThan(0);
  });

  it("le modèle est annoté rgpd technique, sans relation, mappé sur la table", () => {
    const trouve = schema.match(/((?:\/\/\/[^\n]*\n)*)model SeoEquipeDepense \{([\s\S]*?)\n\}/);
    expect(trouve).not.toBeNull();
    const corps = `${trouve?.[1]}\n${trouve?.[2]}`;
    expect(corps).toMatch(/\/\/\/ rgpd: technique — \S+/);
    expect(corps).not.toMatch(/@relation/);
    expect(corps).toContain('@@map("seo_equipe_depenses")');
  });

  it("chaque colonne du modèle est dans le SQL (colonnes @map ou nom brut)", () => {
    const corps = schema.match(/model SeoEquipeDepense \{([\s\S]*?)\n\}/)?.[1] ?? "";
    const sql =
      sqlBrut.match(/CREATE TABLE IF NOT EXISTS "seo_equipe_depenses" \(([\s\S]*?)\n\);/)?.[1] ??
      "";
    expect(sql.length).toBeGreaterThan(0);
    for (const l of corps.split("\n")) {
      const champ = l.trim().match(/^(\w+)\s+\w+/);
      if (!champ || l.trim().startsWith("@@") || l.trim().startsWith("//")) continue;
      const nom = l.match(/@map\("(\w+)"\)/)?.[1] ?? champ[1];
      expect(sql, `SeoEquipeDepense.${champ[1]}`).toContain(`"${nom}"`);
    }
  });

  it("codes en TEXTE : aucune énumération Prisma dans le modèle", () => {
    const corps = schema.match(/model SeoEquipeDepense \{([\s\S]*?)\n\}/)?.[1] ?? "";
    expect(corps).not.toMatch(/^\s+\w+\s+[A-Z]\w*Enum\b/m);
    expect(corps).toMatch(/mode\s+String/);
    expect(corps).toMatch(/etat\s+String/);
  });

  it("horodatage postérieur à la dernière migration de main au moment de la remise à niveau", () => {
    // K1 (20261208150000), puis page_provisoire_affectation_suivi (20261216110000, main du 2026-12-16).
    expect(NOM.slice(0, 14) > "20261208150000").toBe(true);
    expect(NOM.slice(0, 14) > "20261216110000").toBe(true);
  });
});
