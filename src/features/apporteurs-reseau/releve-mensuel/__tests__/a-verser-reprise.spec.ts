// Le relevé dit la reprise en attente sous « À verser », sans la déduire. Données FICTIVES.
import { describe, expect, it } from "vitest";

import { textesDuReleve } from "../pdf";
import { contenuExemple } from "./fixtures";

const texte = (repriseEnAttenteCents?: number) =>
  textesDuReleve(
    {
      ...contenuExemple(),
      aVerser: {
        moisVersement: "2027-02",
        totalTtcCents: 36_000,
        ...(repriseEnAttenteCents ? { repriseEnAttenteCents } : {}),
      },
    },
    { numero: "REL-2027-01-0001", destinataire: "Personne Fictive" },
  ).join("\n");

describe("relevé : reprise en attente", () => {
  it("la somme reste entière et la reprise est dite", () => {
    expect(texte(10_000)).toContain("360,00 €");
    expect(texte(10_000)).toContain(
      "Reprise en attente : 100,00 € HT, pas encore déduite de cette somme.",
    );
  });

  it("aucune reprise : rien n'est dit", () => {
    expect(texte()).not.toContain("Reprise en attente");
  });
});
