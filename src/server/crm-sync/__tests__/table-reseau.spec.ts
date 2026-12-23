/**
 * Fiche CRM3 — les quatre états de la table de suivi des apporteurs.
 * La liste des colonnes est comparée au fichier SQL de la migration.
 */

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({ queryRaw: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { $queryRaw: d.queryRaw } }));

import { COLONNES_TABLE_RESEAU, lireEtatTableReseau } from "../table-reseau";

const lignes = (colonnes: readonly string[]) => colonnes.map((colonne) => ({ colonne }));

beforeEach(() => {
  d.queryRaw.mockReset();
  vi.stubEnv("DATABASE_URL", "postgresql://u:p@localhost:5432/test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("lireEtatTableReseau", () => {
  it("rend « presente » quand toutes les colonnes sont là", async () => {
    d.queryRaw.mockResolvedValue(lignes(COLONNES_TABLE_RESEAU));
    await expect(lireEtatTableReseau()).resolves.toBe("presente");
  });

  it("rend « absente » quand le catalogue ne connaît aucune colonne", async () => {
    d.queryRaw.mockResolvedValue([]);
    await expect(lireEtatTableReseau()).resolves.toBe("absente");
  });

  it("rend « incomplete » quand une colonne manque", async () => {
    d.queryRaw.mockResolvedValue(lignes(COLONNES_TABLE_RESEAU.slice(1)));
    await expect(lireEtatTableReseau()).resolves.toBe("incomplete");
  });

  it("interroge une seule fois le catalogue, dans le schéma courant, sans cache", async () => {
    d.queryRaw.mockResolvedValue([]);
    await lireEtatTableReseau();
    expect(d.queryRaw).toHaveBeenCalledTimes(1);
    const sql = (d.queryRaw.mock.calls[0]?.[0] as readonly string[]).join("?");
    expect(sql).toContain("information_schema.columns");
    expect(sql).toContain("current_schema()");
    expect(sql).not.toMatch(/FROM\s+"?crm_reseau_synchro/i);
    d.queryRaw.mockResolvedValue(lignes(COLONNES_TABLE_RESEAU));
    await expect(lireEtatTableReseau()).resolves.toBe("presente");
  });

  it("rend « non_verifiable » sur erreur de base, et ne journalise qu'un code", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    d.queryRaw.mockRejectedValue(
      Object.assign(new Error("hote-secret:5432 injoignable"), { code: "P1001" }),
    );
    await expect(lireEtatTableReseau()).resolves.toBe("non_verifiable");
    expect(journal.mock.calls).toEqual([["[crm-reseau] table_non_verifiable", "P1001"]]);
  });

  it("journalise « inconnu » quand l'erreur n'a pas de code", async () => {
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    d.queryRaw.mockRejectedValue(null);
    await expect(lireEtatTableReseau()).resolves.toBe("non_verifiable");
    expect(journal.mock.calls).toEqual([["[crm-reseau] table_non_verifiable", "inconnu"]]);
  });

  it("rend « non_verifiable » sur la base stub.invalid, sans requête", async () => {
    vi.stubEnv("DATABASE_URL", "postgresql://stub:stub@stub.invalid:5432/stub");
    await expect(lireEtatTableReseau()).resolves.toBe("non_verifiable");
    expect(d.queryRaw).not.toHaveBeenCalled();
  });

  it("liste exactement les colonnes du fichier SQL de la migration", () => {
    const sql = readFileSync(
      resolve(process.cwd(), "prisma/migrations/20261223120000_crm_reseau_synchro/migration.sql"),
      "utf8",
    );
    const corps = /CREATE TABLE IF NOT EXISTS "crm_reseau_synchro" \(([\s\S]*?)\n\);/.exec(
      sql,
    )?.[1];
    const colonnes = [...(corps ?? "").matchAll(/^\s*"([a-z_]+)"/gm)].map((m) => m[1]);
    expect(colonnes).toEqual([...COLONNES_TABLE_RESEAU]);
  });
});
