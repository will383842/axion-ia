// Qui lit et qui classe les messages : les gardes serveur, rôle par rôle.

import { beforeEach, describe, expect, it, vi } from "vitest";

const { session, lister, transition } = vi.hoisted(() => ({
  session: { role: undefined as string | undefined },
  lister: vi.fn(async () => ({ items: [] })),
  transition: vi.fn(async () => ({ ok: true, relancesRetirees: 0 })),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: session.role } }) }));
vi.mock("@/lib/prisma", () => ({
  prisma: { submission: { findMany: async () => [] } },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("../reads", () => ({ listSubmissions: lister }));
vi.mock("../transitions", () => ({ appliquerTransition: transition, marquerPretASigner: vi.fn() }));

import { ROLES_ADMIN } from "@/server/auth/habilitations";
import { listSubmissionsAction } from "../actions";
import { marquerTraiteAction } from "../reply-actions";
import { ROLES_GESTES_MESSAGE } from "../roles-gestes";

const ID = "11111111-1111-4111-8111-111111111111";

beforeEach(() => vi.clearAllMocks());

describe("lecture des messages", () => {
  it("les six rôles reconnus passent", async () => {
    expect(ROLES_ADMIN).toHaveLength(6);
    for (const role of ROLES_ADMIN) {
      session.role = role;
      await expect(listSubmissionsAction(), role).resolves.toEqual({ items: [] });
    }
    expect(lister).toHaveBeenCalledTimes(6);
  });

  it.each(["inconnu", "", undefined])("rôle %j : refusé, rien n'est lu", async (role) => {
    session.role = role;
    await expect(listSubmissionsAction()).rejects.toThrow("forbidden");
    expect(lister).not.toHaveBeenCalled();
  });
});

describe("classement d'un message", () => {
  it("les rôles acceptés par le serveur n'ont pas bougé", () => {
    expect(ROLES_GESTES_MESSAGE).toEqual(["super_admin", "admin", "editor"]);
  });

  it.each(ROLES_ADMIN)("%s : le serveur suit la liste partagée", async (role) => {
    session.role = role;
    const accepte = ROLES_GESTES_MESSAGE.includes(role);
    expect((await marquerTraiteAction(ID)).ok).toBe(accepte);
    expect(transition).toHaveBeenCalledTimes(accepte ? 1 : 0);
  });
});
