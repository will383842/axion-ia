/**
 * @vitest-environment node
 *
 * [B3a2] W8 : le questionnaire par lien n'est plus proposé aux apporteurs (un seul formulaire : « Ma page »).
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ tx: vi.fn(), enqueue: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: { $transaction: m.tx } }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

import { inviterCollaborateur } from "../inviter";

beforeEach(() => vi.resetAllMocks());

describe("inviterCollaborateur : catégorie apporteur", () => {
  it("raison « apporteur », rien n'est écrit ni enfilé", async () => {
    const r = await inviterCollaborateur({
      categorie: "apporteur",
      email: "claire@exemple.invalid",
      source: "console",
    });
    expect(r).toEqual({ ok: false, raison: "apporteur" });
    expect(m.tx).not.toHaveBeenCalled();
    expect(m.enqueue).not.toHaveBeenCalled();
  });
});
