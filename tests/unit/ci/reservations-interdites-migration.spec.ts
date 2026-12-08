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
  it("n'altère aucune table existante (pas d'ALTER)", () => {
    expect(sansCommentaires(lire("migration.sql"))).not.toMatch(/\bALTER\b/i);
  });
  it("les deux clés étrangères cree_par et leve_par visent admin_users(id) en SET NULL", () => {
    const sql = sansCommentaires(lire("migration.sql"));
    for (const col of ["cree_par", "leve_par"]) {
      expect(sql).toMatch(
        new RegExp(
          `FOREIGN KEY \\("${col}"\\) REFERENCES "admin_users"\\("id"\\) ON DELETE SET NULL`,
        ),
      );
    }
  });
  it('le motif est "motif" VARCHAR(500) NOT NULL', () => {
    expect(sansCommentaires(lire("migration.sql"))).toMatch(/"motif" VARCHAR\(500\) NOT NULL/);
  });
  it("le modèle Prisma InterdictionReservation est aligné sur la migration", () => {
    const schema = readFileSync(join(process.cwd(), "prisma", "schema.prisma"), "utf8");
    const debut = schema.indexOf("model InterdictionReservation {");
    expect(debut).toBeGreaterThan(-1);
    const bloc = schema.slice(debut, schema.indexOf("\n}", debut));
    expect(bloc).toContain('@@map("reservations_interdites")');
    expect(bloc.match(/onDelete: SetNull/g)).toHaveLength(2);
    expect(bloc).toContain("@@index([emailHash])");
  });
});
