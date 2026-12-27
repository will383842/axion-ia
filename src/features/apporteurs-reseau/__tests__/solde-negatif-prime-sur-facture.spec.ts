// Une prime payée sur la facture de la personne ne compense jamais une reprise. Montants INVENTÉS.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ motif: null as string | null }));
vi.mock("@/lib/prisma", () => {
  type Clause = { autofactureAttenteMotif: null | { not: string } };
  // Comme en SQL : « différent de » écarte aussi les valeurs nulles.
  const garde = (c: Clause) =>
    c.autofactureAttenteMotif === null
      ? h.motif === null
      : h.motif !== null && h.motif !== c.autofactureAttenteMotif.not;
  return {
    prisma: {
      commissionApporteur: {
        findMany: async ({ where }: { where: { statut: unknown; OR?: Clause[] } }) => {
          if (where.statut === "reprise")
            return [{ montantCents: -9_000, creeAt: new Date("2026-12-01T10:00:00Z") }];
          if (typeof where.statut === "string") return [];
          return !where.OR || where.OR.some(garde) ? [{ montantCents: 12_300 }] : [];
        },
      },
    },
  };
});

import { MOTIF_FACTURE_APPORTEUR } from "../contrat-primes-reglement";
import { lireSoldeNegatif } from "../solde-negatif";

const LE = new Date("2027-01-10T10:00:00Z");

describe("solde négatif et prime sur facture de la personne", () => {
  beforeEach(() => {
    h.motif = null;
  });
  it("la prime sans autofacture ne cache pas la somme à récupérer", async () => {
    h.motif = MOTIF_FACTURE_APPORTEUR;
    expect(await lireSoldeNegatif("A", LE)).toMatchObject({ soldeCents: 9_000 });
  });
  it.each([null, "le SIRET"])("une commission ordinaire (motif %s) la compense", async (motif) => {
    h.motif = motif;
    expect(await lireSoldeNegatif("A", LE)).toBeNull();
  });
});
