// La garde ou la reprise d'une prime VALIDÉE compte comme la validation : contrat au jour de la commande.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ lectures: 0 }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: {
      findUnique: async () => {
        h.lectures += 1;
        return { signeParSocieteAt: new Date("2027-01-06T10:00:00Z"), resilieAt: null };
      },
    },
    factureFormation: {
      findMany: async () => [
        { id: "F1", emiseAt: null, devis: { acceptedAt: new Date("2027-01-05T10:00:00Z") } },
        { id: "F2", emiseAt: null, devis: { acceptedAt: new Date("2027-01-07T10:00:00Z") } },
      ],
    },
  },
}));

import { recompteDeLaPrimeValidee } from "../prime-contrat-commande";

const preuve = (factureId: string) => ({
  factureId,
  numero: factureId,
  jourFacture: "2027-01-12",
  journees: 1,
  payeeIntegralementLe: "2027-01-12",
});
const brut = { nbJournees: 2, atteintLe: "2027-01-12", preuves: [preuve("F1"), preuve("F2")] };
const COMMANDE = "Votre contrat doit être en cours le jour où le client signe la commande.";

describe("recompte d'une prime validée", () => {
  beforeEach(() => {
    h.lectures = 0;
  });
  it("règlement qui regarde la commande : la Journée commandée avant le contrat ne compte pas", async () => {
    expect(await recompteDeLaPrimeValidee(brut, "A", COMMANDE, 2)).toMatchObject({
      nbJournees: 1,
      atteintLe: null,
    });
  });
  it("règlement sans cette clause : compte inchangé, rien n'est lu", async () => {
    expect(await recompteDeLaPrimeValidee(brut, "A", "Contrat en cours.", 2)).toBe(brut);
    expect(h.lectures).toBe(0);
  });
});
