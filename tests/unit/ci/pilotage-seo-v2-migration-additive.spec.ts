/**
 * PILOTAGE SEO V2, PR K1 — la migration M1 est ADDITIVE : quatre tables neuves, aucune clé étrangère,
 * aucune énumération, aucun DROP / DELETE / UPDATE / INSERT / ALTER ; tout est rejouable.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261208150000_pilotage_seo_v2_indexation";
const sqlBrut = readFileSync(
  path.join(process.cwd(), "prisma", "migrations", NOM, "migration.sql"),
  "utf8",
);
const schema = readFileSync(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8");
const sansCommentaires = (sql: string): string => sql.replace(/--.*$/gm, "");

const TABLES = ["seo_imports_gsc", "seo_motifs_jour", "seo_pages_empreintes", "seo_urls_connues"];
const MODELES: Array<[string, string]> = [
  ["SeoUrlConnue", "seo_urls_connues"],
  ["SeoMotifJour", "seo_motifs_jour"],
  ["SeoImportGsc", "seo_imports_gsc"],
  ["SeoPageEmpreinte", "seo_pages_empreintes"],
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
  if (/CREATE\s+(TABLE|INDEX|UNIQUE\s+INDEX)\s+(?!IF\s+NOT\s+EXISTS)/i.test(sql))
    out.push("non rejouable");
  return out;
}

describe("pilotage SEO V2 K1 — migration M1 additive", () => {
  it("est additive", () => expect(fautes(sqlBrut)).toEqual([]));

  it.each([
    ["un DROP", `${sqlBrut}\nDROP TABLE "clients";`],
    ["un ALTER", `${sqlBrut}\nALTER TABLE "seo_motifs_jour" ADD COLUMN "x" TEXT;`],
    ["un UPDATE", `${sqlBrut}\nUPDATE "seo_motifs_jour" SET "nombre" = 0;`],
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

  it.each(MODELES)(
    "le modèle %s est annoté rgpd technique, sans relation, mappé sur %s",
    (m, t) => {
      const re = new RegExp(`((?:///[^\\n]*\\n)*)model ${m} \\{([\\s\\S]*?)\\n\\}`);
      const trouve = schema.match(re);
      expect(trouve).not.toBeNull();
      const corps = `${trouve?.[1]}\n${trouve?.[2]}`;
      expect(corps).toMatch(/\/\/\/ rgpd: technique — \S+/);
      expect(corps).not.toMatch(/@relation/);
      expect(corps).toContain(`@@map("${t}")`);
    },
  );

  it("aucune énumération Prisma dans les quatre modèles (codes en texte)", () => {
    for (const [m] of MODELES) {
      const corps = schema.match(new RegExp(`model ${m} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
      expect(corps).not.toMatch(/^\s+\w+\s+[A-Z]\w*Enum\b/m);
    }
  });

  it("chaque colonne du modèle est dans le SQL (colonnes @map ou nom brut)", () => {
    for (const [m, t] of MODELES) {
      const corps = schema.match(new RegExp(`model ${m} \\{([\\s\\S]*?)\\n\\}`))?.[1] ?? "";
      const sql =
        sqlBrut.match(
          new RegExp(`CREATE TABLE IF NOT EXISTS "${t}" \\(([\\s\\S]*?)\\n\\);`),
        )?.[1] ?? "";
      for (const l of corps.split("\n")) {
        const champ = l.trim().match(/^(\w+)\s+\w+/);
        if (!champ || l.trim().startsWith("@@") || l.trim().startsWith("//")) continue;
        const nom = l.match(/@map\("(\w+)"\)/)?.[1] ?? champ[1];
        expect(sql, `${m}.${champ[1]}`).toContain(`"${nom}"`);
      }
    }
  });

  it("horodatage postérieur à la dernière migration connue au moment du lot", () => {
    expect(NOM.slice(0, 14) > "20261208120000").toBe(true);
  });
});
