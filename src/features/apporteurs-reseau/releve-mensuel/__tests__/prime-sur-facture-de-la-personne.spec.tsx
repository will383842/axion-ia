// Une prime due sans avenant n'attend aucune autofacture : le relevé demande la facture. Données FICTIVES.
import { describe, expect, it } from "vitest";

import { MOTIF_FACTURE_APPORTEUR } from "../../contrat-primes-reglement";
import { calculerReleve } from "../calcul";
import { textesDuReleve } from "../pdf";
import { commission } from "./fixtures";

const texte = (motif: string) => {
  const { contenu } = calculerReleve({
    periode: "2026-10",
    preparationAt: new Date("2026-11-02T08:00:00Z"),
    commissions: [
      commission({
        activite: "prime_challenge",
        autofactureNumero: null,
        autofactureEmiseAt: null,
        autofactureAttenteMotif: motif,
        autofactureAttenteDepuis: new Date("2026-10-20T10:00:00Z"),
      }),
    ],
    pieces: [],
  });
  return textesDuReleve(contenu, {
    numero: "REL-2026-10-0001",
    destinataire: "Personne Fictive",
  }).join("\n");
};

describe("relevé : prime sur facture de la personne", () => {
  it("demande la facture et n'annonce aucune autofacture", () => {
    const t = texte(MOTIF_FACTURE_APPORTEUR);
    expect(t).toContain("En attente de votre facture depuis le");
    expect(t).toContain("envoyez-nous votre facture");
    expect(t).not.toContain("En attente d'autofacture");
  });

  it("un autre motif garde la phrase d'origine", () => {
    expect(texte("le SIRET")).toContain("En attente d'autofacture depuis le");
  });
});
