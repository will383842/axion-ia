/**
 * @vitest-environment node
 */
// Délégué Prisma absent = erreur (échec fermé), jamais « rien d'ouvert » ni « aucun retrait ».
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/equipe/interrupteurs", async (orig) => ({
  ...(await orig<typeof import("@/server/equipe/interrupteurs")>()),
  interrupteurEquipeActif: async () => true,
}));

import { offreOuOptionOuverte } from "@/features/apporteurs-reseau/option-appel";

import { regimeDemande } from "../garde";

const NOW = new Date("2026-12-21T09:30:00.000Z");

describe("délégué absent : échec fermé", () => {
  it("offreOuOptionOuverte lève une erreur sans délégué teamMemberDemande", async () => {
    await expect(
      offreOuOptionOuverte({} as never, {
        siren: "123456789",
        siret: null,
        maintenant: NOW,
      }),
    ).rejects.toThrow();
  });

  it("offreOuOptionOuverte ne lève rien sans SIREN exploitable (rien à comparer)", async () => {
    await expect(
      offreOuOptionOuverte({} as never, { siren: null, siret: null, maintenant: NOW }),
    ).resolves.toBe(false);
  });

  it("regimeDemande : sans délégué des retraits, le régime n'est jamais appel_v4 (ancien régime)", async () => {
    const db = {
      apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
    };
    expect(await regimeDemande("a1", NOW, db as never, async () => true)).toBeNull();
  });

  it("regimeDemande : avec le délégué, apporteur signé, sans retrait : appel_v4", async () => {
    const db = {
      apporteurReseau: { findUnique: async () => ({ statut: "signe" }) },
      apporteurReseauRetrait: { findFirst: async () => null },
    };
    expect(await regimeDemande("a1", NOW, db as never, async () => true)).toBe("appel_v4");
  });
});
