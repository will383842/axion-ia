import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { REDIRECTIONS_DOUBLONS, RENOMMAGES_SLUG } from "@/lib/galerie/redirections-g9-3";

// Lecture du texte SQL seulement (aucun import de src/server/image-bank/**).
const sql = readFileSync(
  "prisma/migrations/20261202190000_g9_3_galerie_doublons_renommages/migration.sql",
  "utf8",
);
// Le SQL exécutable = sans les commentaires de tête (le retour arrière y cite des UPDATE).
const code = sql
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migration G9-3 (dépublication des doublons, renommages)", () => {
  it("ne contient aucune instruction interdite", () => {
    expect(code).not.toMatch(/\bDELETE\b/i);
    expect(code).not.toMatch(/\bDROP\b/i);
    expect(code).not.toMatch(/\bTRUNCATE\b/i);
    expect(code).not.toMatch(/\bALTER\b/i);
    expect(code).not.toMatch(/deleted_at/i);
    expect(code).not.toMatch(/is_active/i);
    expect(code).not.toMatch(/file_path/i);
    expect(code).not.toMatch(/\bimage_assets\b/i);
  });

  it("ne touche que image_asset_translations, uniquement en UPDATE (1 + 12)", () => {
    const updates = code.match(/\bUPDATE\s+[a-z_]+/gi) ?? [];
    expect(updates).toHaveLength(13);
    for (const u of updates) expect(u).toMatch(/UPDATE\s+image_asset_translations$/i);
    expect(code).not.toMatch(/\b(INSERT|CREATE)\b/i);
  });

  it("bloc A : les 53 sources exactement, gardé par langue fr et is_published", () => {
    const bloc = code.slice(0, code.indexOf("SET slug"));
    expect(bloc).toMatch(/SET is_published = false/);
    expect(bloc).toMatch(/language_code = 'fr'/);
    expect(bloc).toMatch(/AND is_published = true/);
    const slugs = [...bloc.matchAll(/'(axion-ia-[a-z0-9-]+)'/g)].map((m) => m[1]);
    expect(slugs).toHaveLength(53);
    expect([...slugs].sort()).toEqual(Object.keys(REDIRECTIONS_DOUBLONS).sort());
  });

  it("bloc B : 12 UPDATE slug, chacun gardé par langue fr, ancien slug et NOT EXISTS", () => {
    const blocs = code.split(/(?=UPDATE image_asset_translations\s+SET slug)/).slice(1);
    expect(blocs).toHaveLength(12);
    const vus: Record<string, string> = {};
    for (const b of blocs) {
      const m = /SET slug = '([^']+)'\s+WHERE language_code = 'fr'\s+AND slug = '([^']+)'/.exec(b);
      expect(m, b).not.toBeNull();
      vus[m![2] as string] = m![1] as string;
      expect(b).toMatch(/AND NOT EXISTS \(/);
      expect(b).toContain(`t2.slug = '${m![1]}'`);
    }
    expect(vus).toEqual(RENOMMAGES_SLUG);
  });

  it("l'en-tête documente le contexte, la décision de Will et le retour arrière", () => {
    expect(sql).toMatch(/Décision de Will/);
    expect(sql).toMatch(/RETOUR ARRI/);
    expect(sql).toMatch(/Idempotente/);
  });
});
