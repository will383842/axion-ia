// S-10 (PLAN A0-01, PR 1) : la migration de l'historique des photos est additive et réversible sans DROP.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(process.cwd(), "prisma/migrations/20261210120000_team_member_photos");
const sansCommentaires = (sql: string) =>
  sql
    .split("\n")
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n");

describe("migration team_member_photos (S-10)", () => {
  const migration = sansCommentaires(readFileSync(join(DOSSIER, "migration.sql"), "utf8"));
  const rollback = sansCommentaires(readFileSync(join(DOSSIER, "rollback.sql"), "utf8"));

  it("n'a ni DROP, ni DELETE, ni TRUNCATE, ni INSERT", () => {
    expect(migration).not.toMatch(/\b(DROP|DELETE|TRUNCATE|INSERT|UPDATE)\b/i);
  });

  it("ne modifie aucune autre table (aucun ALTER TABLE, aucune clé étrangère)", () => {
    expect(migration).not.toMatch(/ALTER\s+TABLE/i);
    expect(migration).not.toMatch(/FOREIGN\s+KEY|REFERENCES/i);
    const creees = [...migration.matchAll(/CREATE\s+TABLE\s+"([^"]+)"/gi)].map((m) => m[1]);
    expect(creees).toEqual(["team_member_photos"]);
  });

  it("porte les deux CHECK de l'état et de l'origine", () => {
    expect(migration).toContain("team_member_photos_etat_check");
    expect(migration).toContain("'en_examen','refusee','non_publiee','publiee','precedente','retiree'");
    expect(migration).toContain("team_member_photos_origine_check");
    expect(migration).toContain("'espace','ma_page','reprise'");
  });

  it("n'a pas d'index unique partiel (dérive Prisma)", () => {
    expect(migration).not.toMatch(/CREATE\s+UNIQUE\s+INDEX[^;]*\bWHERE\b/i);
  });

  it("rollback.sql met la table de côté sans DROP", () => {
    expect(rollback).not.toMatch(/\bDROP\b/i);
    expect(rollback).toContain('ALTER TABLE "team_member_photos" SET SCHEMA "retrait"');
  });
});
