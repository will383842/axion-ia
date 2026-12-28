import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  count: vi.fn(),
  findMany: vi.fn(),
  nonLues: vi.fn(async (_o?: { sauf?: readonly string[] }) => 0),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    relanceProposee: { count: (...a: unknown[]) => h.count(...a) },
    activityLog: { findMany: (...a: unknown[]) => h.findMany(...a) },
  },
}));
vi.mock("@/server/email/outbox-service", () => ({ compterEnAttente: async () => 0 }));
vi.mock("@/server/qualiopi/alertes/alertes-service", () => ({
  countNonLues: (o?: { sauf?: readonly string[] }) => h.nonLues(o),
}));
vi.mock("@/server/qualiopi/documents/signature/pieces-en-attente", () => ({
  compterPiecesEnAttente: async () => 0,
}));
vi.mock("@/server/qualiopi/parcours/echeances-service", () => ({
  compterEcheancesDepassees: async () => 0,
}));

import { relancesAtraiterWhere } from "@/server/qualiopi/devis/relances-a-traiter-filtre";
import { compterQualiopiNav } from "./qualiopi-nav-counts";

const NOW = new Date("2030-06-01T10:00:00Z");

describe("compteur « relances » du menu et délai demandé par le client", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
    h.count.mockReset().mockResolvedValue(3);
    h.findMany.mockReset();
    h.nonLues.mockClear();
  });

  it("passe au filtre la liste des devis en délai lue dans le journal", async () => {
    h.findMany.mockResolvedValue([
      {
        targetId: "devis-1",
        action: "qualiopi.devis.delai_client.demande",
        changes: { finDelai: "2030-06-08T00:00:00.000Z" },
        createdAt: new Date("2030-05-31T10:00:00Z"),
        id: "a",
      },
    ]);
    const r = await compterQualiopiNav();
    expect(h.count).toHaveBeenCalledWith({ where: relancesAtraiterWhere(NOW, ["devis-1"]) });
    expect(r.relances).toBe(3);
  });

  it("lecture du journal qui rejette : compte quand même, avec le filtre d'origine", async () => {
    h.findMany.mockRejectedValue(new Error("base indisponible"));
    const r = await compterQualiopiNav();
    expect(h.count).toHaveBeenCalledWith({ where: relancesAtraiterWhere(NOW) });
    expect(r.relances).toBe(3);
  });
});

describe("total de « À traiter » : une même chose n'est comptée qu'une fois", () => {
  beforeEach(() => h.nonLues.mockClear());

  it("les alertes de signature et d'e-mails à valider sortent du total, pas de la pastille Alertes", async () => {
    h.count.mockResolvedValue(0);
    h.findMany.mockResolvedValue([]);
    h.nonLues.mockImplementation(async (o) => (o?.sauf ? 4 : 9));
    const r = await compterQualiopiNav();
    expect(r.alertes).toBe(9);
    expect(r.total).toBe(4);
    const sauf = h.nonLues.mock.calls.flatMap((c) => c[0]?.sauf ?? []);
    expect([...sauf].sort()).toEqual([
      "emails_en_attente_validation",
      "signature_contreseing_du",
      "signature_en_attente",
    ]);
  });

  it("une source en panne : le total retombe sur le compte complet, jamais sur moins", async () => {
    h.count.mockResolvedValue(0);
    h.findMany.mockResolvedValue([]);
    h.nonLues.mockImplementation(async (o) => {
      if (o?.sauf) throw new Error("base");
      return 9;
    });
    expect((await compterQualiopiNav()).total).toBe(9);
  });
});
