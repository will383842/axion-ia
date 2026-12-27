import { describe, expect, it } from "vitest";

import { calculerCohortes } from "../cohortes";
import type { Vente } from "../ventes";

const maintenant = new Date("2027-05-10T12:00:00Z");
const groupe = (prefixe: string, n: number, signe: string): [string, Date][] =>
  Array.from({ length: n }, (_, i) => [`${prefixe}${i}`, new Date(signe)]);
const vente = (apporteurId: string, le: string, htCents = 100): Vente => ({
  apporteurId,
  payeeAt: new Date(le),
  htCents,
});

describe("groupes de départ", () => {
  it("part d'actifs par mois civil suivant, à l'heure de Paris", () => {
    // 31 décembre 23 h 30 UTC = janvier à Paris.
    const [c] = calculerCohortes(
      {
        signatures: new Map(groupe("a", 10, "2026-12-31T23:30:00Z")),
        ventes: [
          vente("a0", "2027-02-10T10:00:00Z"),
          vente("a1", "2027-02-28T22:59:59Z"),
          vente("a2", "2027-02-10T10:00:00Z", 99), // sous 1 € : pas actif
          vente("a3", "2027-02-28T23:00:00Z"), // déjà mars à Paris
          vente("a4", "2027-04-05T10:00:00Z"),
          vente("inconnu", "2027-02-10T10:00:00Z"),
        ],
      },
      maintenant,
    );
    expect(c).toEqual({
      mois: "2027-01",
      effectif: 10,
      points: [
        { rang: 1, etat: "mesure", actifs: 2, pourCent: 20 },
        { rang: 3, etat: "mesure", actifs: 1, pourCent: 10 },
        { rang: 6, etat: "a-venir" },
        { rang: 12, etat: "a-venir" },
      ],
    });
  });

  it("sous 10 personnes : ni taux ni nombre d'actifs ; aucun nom ni identifiant", () => {
    const cohortes = calculerCohortes(
      {
        signatures: new Map(groupe("identifiant", 9, "2027-01-15T10:00:00Z")),
        ventes: [vente("identifiant0", "2027-02-10T10:00:00Z")],
      },
      maintenant,
    );
    expect(cohortes[0]?.points[0]).toEqual({ rang: 1, etat: "masque" });
    expect(JSON.stringify(cohortes)).not.toContain("identifiant");
  });

  it("aucun contrat : aucun groupe", () => {
    expect(calculerCohortes({ signatures: new Map(), ventes: [] }, maintenant)).toEqual([]);
  });
});
