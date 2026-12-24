/** K10 : la migration des redirections est ADDITIVE (une table neuve), et rien ne supprime jamais une ligne. */
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Cherchée par son nom : l'horodatage change si la migration est renumérotée avant la fusion.
const dossier = readdirSync("prisma/migrations").find((d) => d.endsWith("_seo_redirections"))!;
const sql = readFileSync(`prisma/migrations/${dossier}/migration.sql`, "utf8").replace(
  /--.*$/gm,
  "",
);
const schema = readFileSync("prisma/schema.prisma", "utf8");
const module301 = ["seo-pilotage/redirections/index.ts", "seo-redirections/liste.ts"]
  .map((f) => readFileSync(`src/server/${f}`, "utf8"))
  .join("\n");

function fautes(s: string): string[] {
  const out: string[] = [];
  if (/\b(DROP|DELETE|UPDATE|TRUNCATE|INSERT|CREATE\s+TYPE|ALTER|REFERENCES)\b/i.test(s))
    out.push("instruction interdite");
  if (/CREATE\s+(TABLE|INDEX|UNIQUE\s+INDEX)\s+(?!IF\s+NOT\s+EXISTS)/i.test(s))
    out.push("non rejouable");
  const objets = [...s.matchAll(/(?:TABLE IF NOT EXISTS|\sON) "(\w+)"/g)].map((m) => m[1]);
  if (objets.some((t) => t !== "seo_redirections")) out.push("autre table");
  return out;
}

describe("migration seo_redirections", () => {
  it("additive, rejouable, une seule table, source unique", () => {
    expect(fautes(sql)).toEqual([]);
    expect(sql).toMatch(/UNIQUE INDEX IF NOT EXISTS "seo_redirections_source_key"/);
  });
  it.each([
    'DROP TABLE "clients";',
    'ALTER TABLE "clients" ADD COLUMN "x" TEXT;',
    'CREATE INDEX IF NOT EXISTS "i" ON "clients"("id");',
  ])("contre-témoin : %s fait rougir", (ajout) => {
    expect(fautes(`${sql}\n${ajout}`).length).toBeGreaterThan(0);
  });
  it("modèle annoté rgpd, sans relation ; aucune suppression dans le module", () => {
    const m = /((?:\/\/\/[^\n]*\n)*)model SeoRedirection \{([\s\S]*?)\n\}/.exec(schema)!;
    expect(m[1]).toMatch(/\/\/\/ rgpd: technique — \S+/);
    expect(m[2]).not.toContain("@relation");
    expect(module301).not.toMatch(/\.delete(Many)?\(/);
  });
});
