/**
 * Facture et convention : les quatre actions de la corbeille refusent, avant toute écriture et
 * toute mise en file, un rôle qui ne peut pas ouvrir le PDF. Base, file et gardes simulées.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "editor",
  template: "facture-envoi" as string | null,
  ecrire: vi.fn(),
  enqueue: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailOutbox: {
      findUnique: async () => ({
        id: "o-1",
        template: h.template,
        recipient: "client@exemple.test",
        locale: "fr",
        payload: {},
        sujet: "Sujet",
        statut: "a_valider",
        clientId: null,
        entityType: null,
        entityId: null,
        attachments: null,
        jobId: null,
      }),
      updateMany: h.ecrire,
    },
    emailAutomationSetting: {
      findUnique: async () => ({ template: h.template, mode: "validation" }),
      findFirst: async () => null,
      create: h.ecrire,
      update: h.ecrire,
      delete: h.ecrire,
    },
  },
}));
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: h.enqueue,
  sonderEnvoiOutboxAvecLien: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u-1", role: h.role } }) }));
vi.mock("@/server/actions/qualiopi/_guards", () => ({
  requireAdminWrite: async () => ({ userId: "u-1", role: h.role }),
  logQualiopiActivity: vi.fn(),
}));

import {
  approuverEmailAction,
  definirReglageEmailAction,
  refuserEmailAction,
  supprimerReglageEmailAction,
} from "@/server/actions/qualiopi/email-outbox";
import {
  PHRASE_GESTE_PIECE_PDF,
  PHRASE_REGLAGE_PIECE_PDF,
} from "@/server/qualiopi/emails/outbox-piece-pdf";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  vi.clearAllMocks();
  delete process.env["DATABASE_URL"];
});

describe.each(["editor", "secretaire", "responsable_qualite"])("rôle %s", (role) => {
  beforeEach(() => {
    h.role = role;
  });

  it.each(["facture-envoi", "convention-envoi"])("%s : approuver et refuser", async (template) => {
    h.template = template;
    await expect(approuverEmailAction({ id: ID })).resolves.toEqual({
      error: PHRASE_GESTE_PIECE_PDF,
    });
    await expect(refuserEmailAction({ id: ID, motif: "non" })).resolves.toEqual({
      error: PHRASE_GESTE_PIECE_PDF,
    });
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });

  // Poser une règle qui lève la relecture, retirer celle qui la maintient. La règle générale
  // est déjà arrêtée par la garde des échanges (les devis), avec sa propre phrase.
  it.each([
    ["facture-envoi", PHRASE_REGLAGE_PIECE_PDF],
    ["convention-envoi", PHRASE_REGLAGE_PIECE_PDF],
    [null, expect.stringContaining("règle générale")],
  ])("réglage %s : poser et retirer", async (template, phrase) => {
    h.template = template;
    await expect(
      definirReglageEmailAction({ scope: "global", clientId: null, template, mode: "auto" }),
    ).resolves.toEqual({ error: phrase });
    const retrait = await supprimerReglageEmailAction({ id: ID });
    expect(retrait).toEqual({ error: expect.any(String) });
    if (template !== null) expect(retrait).toEqual({ error: phrase });
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(h.enqueue).not.toHaveBeenCalled();
  });
});
