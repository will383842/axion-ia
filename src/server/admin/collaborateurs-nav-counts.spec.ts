/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ count: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { teamMember: { count: m.count } } }));

import { compterCollaborateursAValider } from "./collaborateurs-nav-counts";

beforeEach(() => vi.clearAllMocks());

describe("compterCollaborateursAValider", () => {
  it("compte les fiches « a_valider » sans demande d'effacement, rien d'autre", async () => {
    m.count.mockResolvedValue(3);
    expect(await compterCollaborateursAValider()).toBe(3);
    expect(m.count).toHaveBeenCalledWith({
      where: { status: "a_valider", erasureRequestedAt: null },
    });
  });
  it("une fiche « en_apercu » n'est jamais demandée au compte", async () => {
    m.count.mockResolvedValue(0);
    await compterCollaborateursAValider();
    expect(JSON.stringify(m.count.mock.calls[0]![0])).not.toContain("en_apercu");
  });
  it("erreur → 0", async () => {
    m.count.mockRejectedValue(new Error("table absente"));
    expect(await compterCollaborateursAValider()).toBe(0);
  });
});
