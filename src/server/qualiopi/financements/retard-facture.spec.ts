// @vitest-environment node
import { describe, expect, it } from "vitest";
import { echeanceDepassee, factureEnRetard, joursDeRetard, statutAffiche } from "./retard-facture";
import { nbFacturesEnRetard } from "@/features/dossier-client/fiche/lire-en-tete";

/** 30/12/2026 à 17 h à Paris. */
const MAINTENANT = new Date("2026-12-30T16:00:00Z");
const facture = (statut: string, echeance: string | null, payes: number[] = []) => ({
  statut,
  avoirDeId: null,
  echeanceAt: echeance === null ? null : new Date(echeance),
  montantHtCents: 100_000,
  montantTvaCents: 20_000,
  montantTtcCents: 120_000,
  avoirs: [],
  payments: payes.map((amountCents) => ({ amountCents })),
});

describe("« en retard » : le jour de Paris", () => {
  it("le jour même de l'échéance, même l'heure passée, n'est pas en retard", () => {
    const f = facture("en_retard", "2026-12-30T10:00:00Z");
    expect(factureEnRetard(f, MAINTENANT)).toBe(false);
    expect(statutAffiche(f, MAINTENANT)).toBe("emise");
  });

  it("le lendemain est en retard, quel que soit le statut stocké", () => {
    for (const statut of ["emise", "partiellement_payee", "en_retard"]) {
      const f = facture(statut, "2026-12-29T22:30:00Z"); // 29/12 à 23 h 30 à Paris
      expect(statutAffiche(f, MAINTENANT)).toBe("en_retard");
    }
  });

  it("le jour se lit à Paris, pas en UTC", () => {
    // 29/12 à 23 h 30 UTC = 30/12 à Paris : pas en retard le 30.
    expect(echeanceDepassee(new Date("2026-12-29T23:30:00Z"), MAINTENANT)).toBe(false);
    expect(joursDeRetard(new Date("2026-11-30T12:00:00Z"), MAINTENANT)).toBe(30);
  });

  it("échéance future : un « en_retard » stocké redevient partiellement payée", () => {
    const f = facture("en_retard", "2027-01-15T10:00:00Z", [1000]);
    expect(statutAffiche(f, MAINTENANT)).toBe("partiellement_payee");
  });

  it("fiche client : même règle", () => {
    const aujourdhui = new Date("2026-12-30T00:00:00Z");
    expect(
      nbFacturesEnRetard(
        [
          facture("en_retard", "2027-01-15T10:00:00Z"),
          facture("en_retard", "2026-12-30T08:00:00Z"),
          facture("emise", "2026-12-29T08:00:00Z"),
        ],
        aujourdhui,
      ),
    ).toBe(1);
  });
});
