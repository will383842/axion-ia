// Recette lot 2, D2 : une entreprise déclarée qui est DÉJÀ cliente (client actif de même SIREN) est signalée
// dans la console. La règle d'attribution (contrat 3.3) ne change pas : ce signalement n'est qu'une indication.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { clientFindMany, rien, zero } = vi.hoisted(() => ({
  clientFindMany: vi.fn(),
  rien: vi.fn(async () => []),
  zero: vi.fn(async () => 0),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    presentationEntreprise: { findMany: rien },
    client: { findMany: (...a: unknown[]) => clientFindMany(...a) },
    factureFormation: { count: zero },
    devis: { count: zero, findMany: rien },
  },
}));
vi.mock("../reservation-presentation", () => ({
  lireIdsEnGrace: async () => [],
  lireReservations: async () => new Map(),
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return { ...vrai, lireEtablissements: async () => new Map() };
});

import { libelleSignalement } from "../presentations";
import { lireSignalements, signalementDejaConnue } from "../signalements-presentation";

const MAINT = new Date("2026-12-21T10:00:00Z");

beforeEach(() => {
  clientFindMany.mockReset();
});

describe("signalement « déjà cliente »", () => {
  it("un client actif sans facture ni devis est signalé, sans changer la règle d'attribution", async () => {
    clientFindMany.mockResolvedValue([{ id: "c1", siret: null, statut: "client_actif" }]);
    const s = await lireSignalements(
      "649690104",
      MAINT,
      undefined,
      undefined,
      undefined,
      undefined,
      {
        avecDejaCliente: true,
      },
    );
    expect(s).toEqual([{ type: "deja_cliente" }]);
    expect(libelleSignalement(s[0]!)).toBe("Déjà cliente : à examiner avant de valider");
    // Contrat 3.3 : « connue » = facture 24 mois, devis < 6 mois, devis signé non facturé. Rien de tel ici.
    expect(s.some(signalementDejaConnue)).toBe(false);
  });

  it("par défaut (décisions : entrepriseLibre, contact automatique), ce signalement n'existe pas", async () => {
    clientFindMany.mockResolvedValue([{ id: "c1", siret: null, statut: "client_actif" }]);
    expect(await lireSignalements("649690104", MAINT)).toEqual([]);
  });

  it("un simple prospect ou un client inactif n'est pas signalé", async () => {
    clientFindMany.mockResolvedValue([
      { id: "c1", siret: null, statut: "prospect" },
      { id: "c2", siret: null, statut: "client_inactif" },
    ]);
    expect(await lireSignalements("649690104", MAINT)).toEqual([]);
  });

  it("un autre établissement (SIRET différent) n'est pas signalé quand la déclaration vise un établissement", async () => {
    clientFindMany.mockResolvedValue([
      { id: "c1", siret: "64969010400017", statut: "client_actif" },
    ]);
    const s = await lireSignalements(
      "649690104",
      MAINT,
      undefined,
      { siret: "64969010400009", entreprise: false, exclus: [] },
      undefined,
      undefined,
      { avecDejaCliente: true },
    );
    expect(s).toEqual([]);
  });
});
