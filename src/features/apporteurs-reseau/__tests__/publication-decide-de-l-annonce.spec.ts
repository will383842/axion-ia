// A5 : la publication DÉCIDE de l'annonce (case revérifiée côté serveur), elle n'envoie rien.
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "super_admin" as string,
  publier: vi.fn(async (..._a: unknown[]) => ({ ok: true as const })),
  journal: vi.fn(async (..._a: unknown[]) => ({})),
}));
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (u: string) => {
    throw new Error(`REDIRECT:${u}`);
  },
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: { activityLog: { create: h.journal } } }));
vi.mock("../challenge-donnees", () => ({
  creerBrouillon: vi.fn(),
  modifierBrouillon: vi.fn(),
  archiverChallenge: vi.fn(),
  publierChallenge: h.publier,
}));

import { publierChallengeAction } from "../actions-challenges-console";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const fd = (o: Record<string, string> = {}) => {
  const f = new FormData();
  for (const [k, v] of Object.entries({
    id: ID,
    version: "v",
    case1: "oui",
    case2: "oui",
    case3: "oui",
    ...o,
  }))
    f.set(k, v);
  return f;
};
const lancer = (p: Promise<unknown>) =>
  p.then(
    () => "ok",
    (e: Error) => e.message,
  );

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "super_admin";
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED = "true";
});

describe("la publication décide de l'annonce", () => {
  it("interrupteurs allumés + case : publié avec annoncer = true, et la décision est tracée", async () => {
    await lancer(publierChallengeAction(fd({ case5: "oui" })));
    expect(h.publier.mock.calls[0]![3]).toMatchObject({ annoncer: true });
    const actions = h.journal.mock.calls.map(
      (c) => (c[0] as { data: { action: string } }).data.action,
    );
    expect(actions).toContain("challenge_apporteur.annonce_decidee");
    expect(actions).toContain("challenge_apporteur.publie");
  });
  it("interrupteurs allumés SANS la case : refus « cases », rien d'écrit", async () => {
    expect(await lancer(publierChallengeAction(fd()))).toContain("erreur=cases");
    expect(h.publier).not.toHaveBeenCalled();
  });
  it.each([
    ["annonce", "APPORTEUR_CHALLENGES_ANNONCE_ENABLED"],
    ["espace", "APPORTEUR_CHALLENGES_ESPACE_ENABLED"],
  ])(
    "interrupteur « %s » éteint : publié, décision vide, la case n'est pas exigée",
    async (_n, cle) => {
      delete process.env[cle];
      await lancer(publierChallengeAction(fd({ case5: "oui" })));
      expect(h.publier.mock.calls[0]![3]).toMatchObject({ annoncer: false });
      const actions = h.journal.mock.calls.map(
        (c) => (c[0] as { data: { action: string } }).data.action,
      );
      expect(actions).not.toContain("challenge_apporteur.annonce_decidee");
    },
  );
  it("interrupteur éteint et case absente : publié quand même", async () => {
    delete process.env.APPORTEUR_CHALLENGES_ANNONCE_ENABLED;
    await lancer(publierChallengeAction(fd()));
    expect(h.publier).toHaveBeenCalledTimes(1);
  });
});

describe("un admin ne décide pas de l'annonce", () => {
  it("admin : publication refusée « role », aucune écriture, aucune trace", async () => {
    h.role = "admin";
    expect(await lancer(publierChallengeAction(fd({ case5: "oui" })))).toContain("erreur=role");
    expect(h.publier).not.toHaveBeenCalled();
    expect(h.journal).not.toHaveBeenCalled();
  });
});
