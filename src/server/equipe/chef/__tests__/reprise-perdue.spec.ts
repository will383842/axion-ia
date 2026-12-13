import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/queue/queues", () => ({ equipeTextesQueue: null }));

import { motifBlocage } from "../blocage";
import { reprendreChefsPerimes, REPRISES_PERDUE_MAX } from "../reprise-perdue";

function monter(constats: Record<string, unknown> = { depuis: "en_apercu" }, evenements = 1) {
  const db = {
    teamPageAmelioration: {
      findMany: vi
        .fn()
        .mockResolvedValue([
          { id: "c1", memberId: "m1", etat: "en_cours", constats, creeLe: new Date(0) },
        ]),
      updateMany: vi.fn().mockResolvedValue({ count: 1 }),
      update: vi.fn().mockResolvedValue({}),
      create: vi.fn().mockResolvedValue({ id: "c2" }),
      aggregate: vi.fn().mockResolvedValue({ _sum: { coutUsd: 0.3 } }),
    },
    teamPageExamen: { aggregate: vi.fn().mockResolvedValue({ _sum: { coutUsd: 0.2 } }) },
    teamMemberEvent: { count: vi.fn().mockResolvedValue(evenements) },
    teamMember: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
  };
  const queue = { add: vi.fn().mockResolvedValue({}) };
  const alerter = vi.fn().mockResolvedValue("envoye");
  return { db, queue, alerter };
}

describe("reprise d'une tâche chef perdue (lot 6)", () => {
  it("éteint : rien n'est lu", async () => {
    const { db, queue } = monter();
    const n = await reprendreChefsPerimes({
      db: db as never,
      queue: queue as never,
      actif: async () => false,
    });
    expect(n).toBe(0);
    expect(db.teamPageAmelioration.findMany).not.toHaveBeenCalled();
  });

  it("une ligne périmée est close et remplacée par UNE nouvelle tâche, cycles et coût reportés", async () => {
    const { db, queue, alerter } = monter({ depuis: "a_valider", cyclesDejaFaits: 0 }, 2);
    const n = await reprendreChefsPerimes({
      db: db as never,
      queue: queue as never,
      actif: async () => true,
      alerter,
    });
    expect(n).toBe(1);
    expect(db.teamPageAmelioration.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ motif: "perime" }) }),
    );
    const cree = db.teamPageAmelioration.create.mock.calls[0]![0].data;
    expect(cree.constats).toMatchObject({
      depuis: "a_valider",
      cyclesDejaFaits: 1,
      coutDejaUsd: 0.3,
      reprises: 1,
      repris: true,
    });
    // Le coût des examens est déjà dans teamPageAmelioration : on ne relit pas teamPageExamen (double comptage).
    expect(db.teamPageExamen.aggregate).not.toHaveBeenCalled();
    expect(queue.add).toHaveBeenCalledTimes(1);
    expect(alerter).not.toHaveBeenCalled();
  });

  it("une ligne déjà prise par une autre session n'est pas relancée", async () => {
    const { db, queue } = monter();
    db.teamPageAmelioration.updateMany.mockResolvedValue({ count: 0 });
    expect(
      await reprendreChefsPerimes({
        db: db as never,
        queue: queue as never,
        actif: async () => true,
      }),
    ).toBe(0);
    expect(queue.add).not.toHaveBeenCalled();
  });

  it("au-delà des reprises permises : la fiche rejoint la console et Will est alerté, rien n'est relancé", async () => {
    const { db, queue, alerter } = monter({ depuis: "en_apercu", reprises: REPRISES_PERDUE_MAX });
    const n = await reprendreChefsPerimes({
      db: db as never,
      queue: queue as never,
      actif: async () => true,
      alerter,
    });
    expect(n).toBe(0);
    expect(queue.add).not.toHaveBeenCalled();
    expect(db.teamMember.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ data: { status: "a_valider" } }),
    );
    expect(db.teamPageAmelioration.create.mock.calls[0]![0].data.motif).toBe(
      motifBlocage("cycles"),
    );
    expect(alerter).toHaveBeenCalledWith("m1", "cycles");
  });
});
