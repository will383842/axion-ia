// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ upsertTx: vi.fn(), lu: vi.fn(), upsert: vi.fn(), journal: vi.fn() }));
vi.mock("@/server/journal/journaliser", () => ({ journaliser: h.journal }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    setting: { upsert: h.upsert },
    $transaction: (f: (t: unknown) => Promise<unknown>) =>
      f({ setting: { upsert: h.upsertTx, findUnique: h.lu } }),
  },
}));

import { arreterOuverturePages } from "@/server/queue/workers/pages-apporteurs-vagues-worker";

const ARRET = {
  where: { key: "apporteurs_pages.ouverture_auto" },
  update: { value: { mode: "arret" }, updatedBy: null },
};

beforeEach(() => vi.clearAllMocks());

describe("arrêt automatique des ouvertures", () => {
  it("tracé comme acte du système, dans la même transaction", async () => {
    await arreterOuverturePages();
    expect(h.journal.mock.calls[0]![1]).toMatchObject({
      session: null,
      changes: { apres: "arret" },
    });
    expect(h.upsertTx.mock.calls[0]![0]).toMatchObject(ARRET);
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("déjà à l'arrêt en base : ni trace ni écriture", async () => {
    h.lu.mockResolvedValueOnce({ value: { mode: "arret" } });
    await arreterOuverturePages();
    expect(h.journal).not.toHaveBeenCalled();
    expect(h.upsertTx).not.toHaveBeenCalled();
    expect(h.upsert).not.toHaveBeenCalled();
  });

  it("journal en échec : l'arrêt est écrit quand même", async () => {
    h.journal.mockRejectedValueOnce(new Error("journal"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    await arreterOuverturePages();
    expect(h.upsertTx).not.toHaveBeenCalled();
    expect(h.upsert.mock.calls[0]![0]).toMatchObject(ARRET);
  });
});
