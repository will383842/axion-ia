// Publier ou retirer un challenge rafraîchit la page publique ; un refus ne le fait pas.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  publier: vi.fn(),
  archiver: vi.fn(),
  rafraichir: vi.fn(async () => false),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: "super_admin" } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: vi.fn() } } }));
vi.mock("../challenge-donnees", () => ({
  publierChallenge: h.publier,
  archiverChallenge: h.archiver,
  creerBrouillon: vi.fn(),
  modifierBrouillon: vi.fn(),
}));
vi.mock("../challenge-public-rafraichir", () => ({
  rafraichirPagePubliqueChallenges: h.rafraichir,
}));

import { archiverChallengeAction, publierChallengeAction } from "../actions-challenges-console";

const fd = () => {
  const f = new FormData();
  f.set("id", "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b");
  for (const k of ["case1", "case2", "case3", "confirmer"]) f.set(k, "oui");
  return f;
};

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("APPORTEUR_CHALLENGES_CONSOLE_ENABLED", "true");
});

describe.each([
  ["publication", publierChallengeAction, h.publier, "retour=publie"],
  ["retrait", archiverChallengeAction, h.archiver, "retour=archive"],
] as const)("%s", (_n, action, geste, retour) => {
  it("rafraîchit ; un échec du rafraîchissement n'arrête rien", async () => {
    geste.mockResolvedValue({ ok: true });
    await expect(action(fd())).rejects.toThrow(retour);
    expect(h.rafraichir).toHaveBeenCalledTimes(1);
  });
  it("refus : aucun rafraîchissement", async () => {
    geste.mockResolvedValue({ ok: false, code: "modifie" });
    await expect(action(fd())).rejects.toThrow("erreur=");
    expect(h.rafraichir).not.toHaveBeenCalled();
  });
});
