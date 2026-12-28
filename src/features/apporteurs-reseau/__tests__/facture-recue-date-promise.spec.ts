/**
 * @vitest-environment node
 * La date promise d'une prime attendue vient du même lecteur que l'échéance des autofactures.
 * Règlements et montants inventés.
 */
import { describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ reglement: "" }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    commissionApporteur: {
      findMany: async () => [
        {
          id: "c1",
          apporteurId: "a1",
          statut: "due",
          montantCents: 1_000,
          factureId: "p1",
          apporteur: { prenom: "Alex", nom: "Essai" },
        },
      ],
    },
    challengePrime: {
      findMany: async () => [
        {
          id: "p1",
          commissionId: "c1",
          challengeId: "ch1",
          nbJournees: 2,
          atteintLe: new Date("2031-03-20T10:00:00Z"),
          preuves: [{ journees: 2, payeeIntegralementLe: "2031-03-20" }],
        },
      ],
    },
    challengePrimeVersement: { findMany: async () => [] },
    challengeApporteur: {
      findMany: async () => [{ id: "ch1", titre: "Essai", reglement: m.reglement, seuil: 2 }],
    },
  },
}));

import { lirePrimesAttendues } from "../facture-recue";

describe("date promise d'une prime attendue", () => {
  it.each([
    // Phrases des règlements d'avant le versement mensuel : mêmes dates qu'avant.
    [
      "Versée au plus tard 30 jours après le paiement intégral de la deuxième Journée.",
      "2031-04-19",
    ],
    [
      "Chaque niveau atteint est versé au plus tard le 6 juin 2031, ou 65 jours après la remise du dernier rapport nécessaire.",
      "2031-06-06",
    ],
    // Phrases du versement mensuel.
    [
      "Chaque niveau atteint est versé au plus tard le 10 juin 2031 ou, si la vérification du dernier rapport nécessaire finit après le mois de mai 2031, au plus tard le 10 du mois qui suit la fin de cette vérification.",
      "2031-06-10",
    ],
    [
      "Il est versé au plus tard le 10 du mois qui suit le paiement en entier de la Journée qui le fait atteindre.",
      "2031-04-10",
    ],
    ["Payé bientôt.", null],
  ])("%s", async (reglement, attendu) => {
    m.reglement = reglement;
    expect((await lirePrimesAttendues())[0]!.datePromise).toBe(attendu);
  });
});
