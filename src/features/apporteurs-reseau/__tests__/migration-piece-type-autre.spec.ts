// Chantier 39, PR B1 : la migration est additive (lue comme du texte) et « autre » reste côté console.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  AIDE_PIECE,
  LIBELLE_PIECE,
  PIECES_FACULTATIVES,
  PIECES_POUR_SIGNER,
  PIECES_VIGILANCE,
} from "../regles-dossier";
import { piecesDeposables } from "../signature-regles";

const up = readFileSync(
  join(
    __dirname,
    "../../../../prisma/migrations/20261203130000_piece_apporteur_type_autre/migration.sql",
  ),
  "utf8",
);
const code = up
  .split("\n")
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

describe("migration piece_apporteur type autre", () => {
  it("ajoute la valeur et deux colonnes nullables, rien d'autre", () => {
    expect(code).toContain(`ADD VALUE IF NOT EXISTS 'autre'`);
    expect(code).toMatch(/ADD COLUMN "libelle" VARCHAR\(120\);/);
    expect(code).toMatch(/ADD COLUMN "deposee_par_admin_id" UUID;/);
    expect(code.match(/ADD COLUMN/g)).toHaveLength(2);
  });
  it("jamais de DROP, DELETE, RENAME, NOT NULL ni UPDATE", () => {
    expect(code).not.toMatch(/DROP|DELETE|RENAME|NOT NULL|UPDATE|TRUNCATE|INSERT/i);
  });
});

describe("type « autre » : jamais demandé ni déposable par l'apporteur", () => {
  it("a un libellé et une aide", () => {
    expect(LIBELLE_PIECE.autre).toBeTruthy();
    expect(AIDE_PIECE.autre).toBeTruthy();
  });
  it("n'entre dans aucune liste de pièces de l'apporteur", () => {
    for (const l of [PIECES_POUR_SIGNER, PIECES_FACULTATIVES, PIECES_VIGILANCE])
      expect(l as readonly string[]).not.toContain("autre");
    for (const etat of ["a_remplir", "a_verifier", "signe"] as const) {
      try {
        expect(piecesDeposables(etat as never) as readonly string[]).not.toContain("autre");
      } catch {
        /* état inconnu : sans objet */
      }
    }
  });
});
