/** Retour arrière de `seo_equipe_depenses` (table d'argent) : présent, prudent, sans aucune destruction. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const sql = readFileSync(
  join(process.cwd(), "prisma/migrations/20261216120000_seo_equipe_depenses/rollback.sql"),
  "utf8",
);
const code = sql.replace(/^--.*$/gm, "");

describe("rollback.sql de seo_equipe_depenses", () => {
  it("met la table de côté dans « retrait », dans une transaction", () => {
    expect(code).toMatch(/BEGIN;[\s\S]*COMMIT;/);
    expect(code).toContain('CREATE SCHEMA IF NOT EXISTS "retrait";');
    expect(code).toContain('ALTER TABLE IF EXISTS "seo_equipe_depenses" SET SCHEMA "retrait";');
  });

  it("ne détruit rien", () => {
    expect(code).not.toMatch(/\b(DROP|DELETE|TRUNCATE|UPDATE|INSERT)\b/i);
  });

  it("refuse tant qu'une réservation n'est pas soldée", () => {
    expect(code).toMatch(/"etat" = ''reservee''[\s\S]*RAISE EXCEPTION/);
  });

  it("donne le repli par renommage : table, clé primaire et chaque index", () => {
    for (const nom of ["", "_pkey", "_cle_idem_key", "_reserve_le_idx", "_semaine_compte_idx"])
      expect(sql).toContain(`"seo_equipe_depenses${nom}" RENAME TO`);
  });
});
