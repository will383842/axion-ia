// Correctif E2 : l'indication console « déjà cliente » (client actif sans facture ni devis récent) ne change
// aucune décision : `entrepriseLibre` reste vrai.
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { rien, zero } = vi.hoisted(() => ({
  rien: vi.fn(async () => []),
  zero: vi.fn(async () => 0),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: rien },
    client: {
      findMany: vi.fn(async () => [{ id: "c1", siret: null, statut: "client_actif" }]),
    },
    factureFormation: { count: zero },
    devis: { count: zero, findMany: rien },
  },
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireIdsEnGrace: async () => [],
  lireReservations: async () => new Map(),
}));
vi.mock("@/features/apporteurs-reseau/etablissement-presentation", async (orig) => {
  const vrai =
    await orig<typeof import("@/features/apporteurs-reseau/etablissement-presentation")>();
  return { ...vrai, lireEtablissements: async () => new Map() };
});
vi.mock("@/features/apporteurs-reseau/occupation", () => ({
  priseEnChargeSocieteOccupe: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/option-appel", () => ({
  optionAppelOccupe: async () => false,
}));

import { entrepriseLibre } from "../entreprise-libre";

describe("entrepriseLibre : client actif seul", () => {
  it("un client actif sans facture ni devis récent reste « libre » (aucune décision ne change)", async () => {
    expect(await entrepriseLibre("64969010400009", new Date("2026-12-21T10:00:00Z"))).toBe(true);
  });
});
