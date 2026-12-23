import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { LIBELLE_PIECE } from "../regles-dossier";
import { PIECE_REDEMANDEE } from "../kbis-auto";

describe("justificatif d'immatriculation : jamais « Kbis » seul pour l'apporteur", () => {
  it("le libellé de référence cite les trois pièces", () => {
    expect(LIBELLE_PIECE.immatriculation).toBe(
      "Justificatif d'immatriculation (Kbis, extrait RNE ou avis de situation SIRENE)",
    );
  });
  it("la pièce redemandée par e-mail cite le justificatif complet", () => {
    expect(PIECE_REDEMANDEE).toContain("extrait RNE ou avis de situation SIRENE");
  });
  it("l'aperçu de l'e-mail de démarrage ne dit plus « extrait d'immatriculation »", () => {
    const src = readFileSync("src/lib/email/templates/apporteur-demarrage.tsx", "utf8");
    expect(src).not.toContain("votre extrait d'immatriculation");
  });
});
