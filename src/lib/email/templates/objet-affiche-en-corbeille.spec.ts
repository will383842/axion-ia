/**
 * La corbeille « à valider » affiche l'objet du gabarit, donc celui qui part : les trois émetteurs
 * (renvoi de devis, confirmation de commande, convention) ne fixent plus d'objet à part.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { sujetDuGabarit } from "./index";

describe("objet affiché en corbeille", () => {
  it.each([
    "src/server/actions/qualiopi/facturation-emails.ts",
    "src/server/qualiopi/devis/confirmation-commande.ts",
    "src/server/actions/qualiopi/piece-lien-signature.ts",
  ])("%s ne fixe plus d'objet à part", (chemin) => {
    const source = readFileSync(join(process.cwd(), chemin), "utf8");
    expect(source).not.toMatch(/sujet: `(Devis|Confirmation de commande|Convention à signer)/);
  });

  it("les objets réels des trois e-mails", () => {
    const numero = "AXI-DEV-2026-014";
    expect(sujetDuGabarit("devis-envoi", "fr", { numero })).toBe(`Votre devis ${numero}`);
    expect(sujetDuGabarit("devis-commande-confirmation", "fr", { numero })).toBe(
      `Commande confirmée : ${numero}`,
    );
    expect(sujetDuGabarit("convention-envoi", "fr", { titreFormation: "IA pour tous" })).toBe(
      "Convention à signer : IA pour tous",
    );
  });
});
