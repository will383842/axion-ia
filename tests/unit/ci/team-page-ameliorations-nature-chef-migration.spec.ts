/** La migration élargit la contrainte `nature` (chef, analyse_locale) sans toucher aux données. */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const NOM = "20261214100000_team_page_ameliorations_nature_chef";
const DOSSIER = join(process.cwd(), "prisma", "migrations", NOM);
const code = (f: string) =>
  readFileSync(join(DOSSIER, f), "utf8")
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

describe("migration team_page_ameliorations nature chef", () => {
  it("migration.sql et rollback.sql existent, horodatage le plus récent", () => {
    expect(existsSync(join(DOSSIER, "migration.sql"))).toBe(true);
    expect(existsSync(join(DOSSIER, "rollback.sql"))).toBe(true);
    const autres = readdirSync(join(process.cwd(), "prisma", "migrations")).filter(
      (d) => /^\d{14}_/.test(d) && d !== NOM,
    );
    expect(autres.some((d) => d.slice(0, 14) > NOM.slice(0, 14))).toBe(false);
  });
  it("idempotente, élargit à chef, aucune suppression de données", () => {
    const c = code("migration.sql");
    expect(c).toMatch(/DROP CONSTRAINT IF EXISTS "team_page_ameliorations_nature_check"/);
    expect(c).toMatch(/IN \('amelioration', 'similarite', 'analyse_locale', 'chef'\)/);
    expect(c).not.toMatch(/\b(DELETE|TRUNCATE|UPDATE|RENAME)\b/i);
  });
  it("rollback refuse s'il reste des lignes chef, ne supprime rien", () => {
    const c = code("rollback.sql");
    expect(c).toMatch(/RAISE EXCEPTION/);
    expect(c).not.toMatch(/\b(DELETE|TRUNCATE|UPDATE)\b/i);
  });
});
