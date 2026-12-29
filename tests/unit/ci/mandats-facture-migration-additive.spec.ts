/**
 * La migration `challenges_mandats_facture` (prime sans facture à écrire) est ADDITIVE : une table neuve,
 * rien d'existant n'est touché ; la preuve est en ajout seul et le retour arrière la refuse dès un accord.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const DOSSIER = join(
  process.cwd(),
  "prisma",
  "migrations",
  "20261230100000_apporteur_accord_facture_prime",
);
const lire = (f: string) => readFileSync(join(DOSSIER, f), "utf8");
const plat = (sql: string) =>
  sql
    .split(/\r?\n/)
    .filter((l) => !l.trim().startsWith("--"))
    .join("\n")
    .replace(/\s+/g, " ");

describe("migration de l'accord de facturation d'une prime : additive", () => {
  const sql = plat(lire("migration.sql"));

  it("une seule table neuve, aucun retrait ni changement d'une table existante", () => {
    expect(sql.match(/CREATE TABLE/g)).toHaveLength(1);
    expect(sql).not.toMatch(/\b(ALTER TABLE|DROP|TRUNCATE ON "(?!challenges_mandats_facture))/);
    expect(sql).not.toMatch(/\b(UPDATE "|INSERT INTO|DELETE FROM)/);
  });

  it("un seul accord actif par challenge et par apporteur", () => {
    expect(sql).toMatch(
      /CREATE UNIQUE INDEX "challenges_mandats_facture_un_actif_uniq" ON "challenges_mandats_facture"\("challenge_id", "apporteur_id"\) WHERE "retire_le" IS NULL/,
    );
  });

  it("la preuve est en ajout seul (ligne et table)", () => {
    expect(sql).toContain("BEFORE UPDATE OR DELETE ON");
    expect(sql).toContain("BEFORE TRUNCATE ON");
  });

  it("le retour arrière refuse de perdre une preuve", () => {
    expect(plat(lire("rollback.sql"))).toMatch(/IF EXISTS .*retour arrière refusé/);
  });
});
