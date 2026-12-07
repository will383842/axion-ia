/**
 * La migration `reservations_interdites` (plan 2026-12-07) est ADDITIVE : une table, deux index
 * (dont un unique partiel), deux clés étrangères. Le rollback ne contient aucune instruction SQL.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261208090000_reservations_interdites",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const sansCommentaires = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .trim();

describe("migration reservations_interdites", () => {
  it("ne contient ni DROP ni DELETE (« ON DELETE SET NULL » des clés étrangères exclu)", () => {
    const sql = sansCommentaires(lire("migration.sql")).replace(/ON DELETE SET NULL/gi, "");
    expect(sql).not.toMatch(/\b(?:DROP|DELETE|TRUNCATE)\b/i);
  });
  it("le rollback ne contient aucune instruction SQL", () => {
    expect(sansCommentaires(lire("rollback.sql"))).toBe("");
  });
  it("l'index unique partiel sur email_hash (leve_le IS NULL) est présent", () => {
    expect(sansCommentaires(lire("migration.sql"))).toMatch(
      /CREATE UNIQUE INDEX[^;]*ON "reservations_interdites"\("email_hash"\) WHERE "leve_le" IS NULL;/,
    );
  });
});
