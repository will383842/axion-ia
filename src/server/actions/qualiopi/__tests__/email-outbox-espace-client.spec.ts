/**
 * Espace client (ADR 0086) : aucune règle ne peut retenir un lien d'accès dans la corbeille.
 * Base, file et gardes simulées ; le rôle est le plus élevé, le refus ne dépend pas de lui.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ creer: vi.fn(), modifier: vi.fn(), existante: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailAutomationSetting: { findFirst: h.existante, create: h.creer, update: h.modifier },
  },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: vi.fn(),
  sonderEnvoiOutboxAvecLien: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: "super_admin" } }) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: "super_admin" }),
  logQualiopiActivity: vi.fn(),
}));

import { definirReglageEmailAction } from "@/server/actions/qualiopi/email-outbox";
import { PHRASE_RETENUE_ESPACE_CLIENT } from "@/server/email/outbox-policy";

const CLIENT = "11111111-1111-4111-8111-111111111111";
const GABARITS = ["espace-client-invitation", "espace-client-lien"];

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env["DATABASE_URL"];
  h.existante.mockResolvedValue(null);
  h.creer.mockResolvedValue({ id: "r-1" });
  h.modifier.mockResolvedValue({ id: "r-1" });
});

describe.each(GABARITS)("%s", (template) => {
  it.each([
    ["global", null],
    ["client", CLIENT],
  ] as const)("portée %s : « à valider » est refusé, rien n'est écrit", async (scope, clientId) => {
    for (const existante of [null, { id: "r-1" }]) {
      h.existante.mockResolvedValue(existante);
      await expect(
        definirReglageEmailAction({ scope, clientId, template, mode: "validation" }),
      ).resolves.toEqual({ error: PHRASE_RETENUE_ESPACE_CLIENT });
    }
    expect(h.creer).not.toHaveBeenCalled();
    expect(h.modifier).not.toHaveBeenCalled();
  });

  it("« automatique » reste permis", async () => {
    await expect(
      definirReglageEmailAction({ scope: "global", template, mode: "auto" }),
    ).resolves.toEqual({ data: { id: "r-1" } });
  });
});

it("un autre gabarit et la règle générale peuvent toujours être mis « à valider »", async () => {
  for (const template of ["qualiopi-convocation", null]) {
    await expect(
      definirReglageEmailAction({ scope: "global", template, mode: "validation" }),
    ).resolves.toEqual({ data: { id: "r-1" } });
  }
  expect(h.creer).toHaveBeenCalledTimes(2);
});
