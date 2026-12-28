// @vitest-environment node

/** `chargerEmails` pose `reprenable` d'après la ligne lue en base (essais, motif, échéance). */

import { describe, it, expect, vi } from "vitest";

const d = vi.hoisted(() => ({ findMany: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    emailLog: {
      findMany: (...a: unknown[]) => d.findMany(...a),
      count: async () => 1,
      groupBy: async () => [],
    },
  },
}));
vi.mock("../rattachement-client", () => ({
  clientsDesLignes: async () => new Map(),
  idsLiesAuClient: async () => [],
}));

import { chargerEmails } from "../query";

const enAttente = (id: string, attempts: number) => ({
  id,
  status: "pending",
  jobId: `job-${id}`,
  error: null,
  attempts,
  dueAt: new Date(Date.now() - 20 * 60_000),
  contenu: null,
});

describe("chargerEmails — « Reprendre l'envoi »", () => {
  it("une ligne essayée est reprenable, une ligne jamais essayée ne l'est pas", async () => {
    d.findMany.mockResolvedValue([enAttente("essayee", 1), enAttente("neuve", 0)]);

    const r = await chargerEmails(
      {
        jours: 30,
        statut: null,
        gabarit: null,
        destinataire: null,
        sessionId: null,
        page: 1,
      },
      "admin",
    );

    expect(r.lignes.map((l) => [l.id, l.reprenable])).toEqual([
      ["essayee", true],
      ["neuve", false],
    ]);
  });
});
