import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const racine = process.cwd();
const dossier = readdirSync(join(racine, "prisma/migrations")).find((d) =>
  d.endsWith("_epingles_sur_page"),
);
const sql = dossier
  ? readFileSync(join(racine, "prisma/migrations", dossier, "migration.sql"), "utf8")
  : "";
const code = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");
// Les actions référentielles de la clé étrangère ne sont pas des instructions DML.
const instructions = code.replace(/ON (UPDATE|DELETE) (CASCADE|RESTRICT|SET NULL)/g, "");
const schema = readFileSync(join(racine, "prisma/schema.prisma"), "utf8");

describe("migration epingles_sur_page : additive et rejouable (AGENTS.md, DEUX conteneurs)", () => {
  it("existe", () => expect(dossier).toBeDefined());
  it("ne contient ni DROP, ni RENAME, ni UPDATE, ni DELETE, ni TRUNCATE, ni ALTER COLUMN", () => {
    expect(instructions).not.toMatch(/\b(DROP|RENAME|UPDATE|DELETE|TRUNCATE|INSERT)\b/i);
    expect(code).not.toMatch(/ALTER\s+TABLE\s+"(?!epingles_sur_page")\w+"/i);
    expect(code).not.toMatch(/ALTER\s+COLUMN/i);
    expect(code).not.toMatch(/CREATE\s+TYPE/i);
  });
  it("ne crée que les deux tables du plan", () => {
    const tables = [...code.matchAll(/CREATE TABLE IF NOT EXISTS "(\w+)"/g)].map((m) => m[1]);
    expect(tables.sort()).toEqual(["epingle_receptions", "epingles_sur_page"]);
    expect(code).not.toMatch(/CREATE TABLE (?!IF NOT EXISTS)/);
  });
  it("chaque CREATE est rejouable", () => {
    expect(code).not.toMatch(/CREATE (UNIQUE )?INDEX (?!IF NOT EXISTS)/);
    expect(code).toMatch(/IF NOT EXISTS \(\s*SELECT 1 FROM pg_constraint/);
  });
  it("clé unique (visuel_id, index) et index (chemin, retiree_le)", () => {
    expect(code).toContain('UNIQUE INDEX IF NOT EXISTS "epingles_sur_page_visuel_id_index_key"');
    expect(code).toContain('("visuel_id", "index")');
    expect(code).toContain('("chemin", "retiree_le")');
  });
  it("toute colonne nouvelle est nullable ou porte une valeur par défaut", () => {
    // Table neuve : l'ancien code l'ignore. Les colonnes NOT NULL sans défaut sont
    // celles que le plan impose à l'insertion (clé, chemin, image, textes).
    for (const c of ["type", "personne", "ordre", "index", "recue_le"])
      expect(code).toMatch(new RegExp(`"${c}"[^,\\n]* DEFAULT `));
    expect(code).toMatch(/"lien_zernio" VARCHAR\(1000\),/);
    expect(code).toMatch(/"texte_infographie" TEXT,/);
  });
  it("`type` est une chaîne, pas une énumération Prisma", () => {
    expect(schema).toMatch(/model EpingleSurPage \{[\s\S]*?\n\s+type\s+String\s/);
    expect(schema).not.toMatch(/enum\s+\w*Epingle/i);
  });
  it("le schéma Prisma déclare les deux modèles", () => {
    expect(schema).toMatch(/model EpingleSurPage \{/);
    expect(schema).toMatch(/model EpingleReception \{/);
    expect(schema).toMatch(/@@unique\(\[visuelId, index\]\)/);
    expect(schema).toMatch(/@@index\(\[chemin, retireeLe\]\)/);
  });
});

describe("SOURCE_TYPES", () => {
  // Lu comme du texte : importer le module image-bank hors de ses zones est interdit
  // par `pnpm image-bank:isolation-check` (§ 7.1).
  const constantes = readFileSync(join(racine, "src/server/image-bank/constants.ts"), "utf8");
  const ligne = /export const SOURCE_TYPES = \[([^\]]*)\] as const;/.exec(constantes);
  const valeurs = (ligne?.[1] ?? "").split(",").map((v) => v.trim().replace(/"/g, ""));
  it("accepte « epingle » sans retirer ai_generated", () => {
    expect(valeurs).toContain("epingle");
    expect(valeurs).toContain("ai_generated");
    expect("epingle".length).toBeLessThanOrEqual(20); // image_assets.source_type VARCHAR(20)
  });
});
