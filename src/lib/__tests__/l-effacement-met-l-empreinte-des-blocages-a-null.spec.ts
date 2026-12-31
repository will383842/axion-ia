/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

// La trace durable est jugée sur Postgres (`tests/integration/emails-manuels/trace-durable.spec.ts`).
vi.mock("@/server/email-manuel/trace-effacement", () => ({
  preparerTrace: async () => [],
  preparerTraces: async () => [],
  ecrireTrace: async () => {},
  operationsTrace: () => [],
}));
// Régime garde (lot L3) : l'empreinte d'e-mail d'un blocage de déclaration est pseudonymisée ; elle est remise à NULL
// avec la personne (même sort que `contact_email_hash`). La ligne reste : motif et dates sont la preuve contractuelle.
vi.mock("server-only", () => ({}));

const h = vi.hoisted(() => ({
  blocages: vi.fn(),
  demandes: vi.fn(),
  fiches: vi.fn(),
}));

vi.mock("@/lib/security/email-hash", () => ({
  hashEmail: () => "h",
  hashEmailForLookup: () => "empreinte-lookup",
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    crmReseauCandidatSynchro: {
      findUnique: async () => null,
      updateMany: async () => ({ count: 0 }),
    },
    submission: { findMany: async () => [], updateMany: h.fiches },
    teamMemberDemande: { findMany: async () => [], updateMany: h.demandes },
    apporteurBlocageDeclaration: { updateMany: h.blocages },
  },
}));

import { eraseSubmissionsForEmail } from "@/lib/rgpd-erase";

beforeEach(() => {
  vi.clearAllMocks();
  h.demandes.mockResolvedValue({ count: 0 });
  h.blocages.mockResolvedValue({ count: 1 });
  h.fiches.mockResolvedValue({ count: 1 });
});

describe("effacement d'une personne : blocages de déclaration", () => {
  it("remet l'empreinte d'e-mail des blocages à NULL, sans supprimer la ligne", async () => {
    await eraseSubmissionsForEmail("personne@exemple.invalid");
    expect(h.blocages).toHaveBeenCalledWith({
      where: { empreinteEmail: "empreinte-lookup" },
      data: { empreinteEmail: null },
    });
  });

  it("table pas encore migrée (P2021) : l'effacement aboutit", async () => {
    h.blocages.mockRejectedValue(Object.assign(new Error("absente"), { code: "P2021" }));
    await expect(eraseSubmissionsForEmail("personne@exemple.invalid")).resolves.toEqual({
      anonymized: 1,
    });
  });

  it("toute autre panne remonte (pas d'effacement silencieusement incomplet)", async () => {
    h.blocages.mockRejectedValue(new Error("connexion perdue"));
    await expect(eraseSubmissionsForEmail("personne@exemple.invalid")).rejects.toThrow(
      "connexion perdue",
    );
  });
});

describe("effacement d'une personne : la fiche du message", () => {
  it("retire la clé anti-doublon, qui porte une empreinte de la demande", async () => {
    await eraseSubmissionsForEmail("personne@exemple.invalid");
    expect(h.fiches).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ idempotencyKey: null }) }),
    );
  });
});
