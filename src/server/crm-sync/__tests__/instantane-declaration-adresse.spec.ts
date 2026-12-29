// Recette CRM, défaut 7 : la rue, le code postal et la ville partent séparément.
import { describe, expect, it } from "vitest";

import { composerAdresse } from "@/features/apporteurs-reseau/declaration-champs";

import { instantaneDeclaration } from "../instantane-declaration";

const entree = (adresse: string) => ({
  presentationId: "8a1c2f3e-1111-4222-8333-444455556666",
  apporteurId: "9b1c2f3e-1111-4222-8333-444455556666",
  siren: "732829320",
  denomination: "Entreprise Test",
  adresse,
  personneNom: "Claire Témoin",
  personneEmail: "claire@exemple.test",
});

function entreprise(adresse: string) {
  const r = instantaneDeclaration(entree(adresse), new Date("2026-12-28T10:00:00Z"));
  if ("anomalie" in r) throw new Error(r.anomalie.motif);
  return r.corps.entreprise;
}

describe("adresse d'une déclaration", () => {
  it("adresse composée par le formulaire : trois clés", () => {
    expect(entreprise(composerAdresse("12 rue des Fleurs, bât. A", "69003", "Lyon"))).toEqual({
      siren: "732829320",
      denomination: "Entreprise Test",
      address: "12 rue des Fleurs, bât. A",
      postcode: "69003",
      city: "Lyon",
    });
  });
  it("autre forme : envoyée telle quelle, aucune clé inventée", () => {
    expect(entreprise("12 rue des Fleurs Lyon")).toEqual({
      siren: "732829320",
      denomination: "Entreprise Test",
      address: "12 rue des Fleurs Lyon",
    });
  });
});
