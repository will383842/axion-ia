// F1, test 7 : « Relancer le constat » — rôle le plus élevé seul, interrupteur allumé, un seul challenge.
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  constats: [] as Array<[Date, { challengeId?: string }]>,
  journal: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../challenge-constat", () => ({
  recompterPrime: vi.fn(),
  constaterChallenges: vi.fn(async (d: Date, o: { challengeId?: string }) => {
    h.constats.push([d, o]);
    return 2;
  }),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    activityLog: {
      create: async ({ data }: { data: Record<string, unknown> }) => h.journal.push(data),
    },
  },
}));

import { relancerConstat } from "../actions-primes-console";

beforeEach(() => {
  process.env.APPORTEUR_CHALLENGES_CONSOLE_ENABLED = "true";
  process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "true";
  h.role = "super_admin";
  h.constats = [];
  h.journal = [];
});

describe("relancerConstat", () => {
  it("refuse sans le rôle `valider_prime`, rien n'est lancé", async () => {
    h.role = "admin";
    expect(await relancerConstat(CH)).toMatchObject({ ok: false, code: "role" });
    expect(h.constats).toHaveLength(0);
  });

  it("refuse si l'interrupteur est éteint", async () => {
    process.env.APPORTEUR_CHALLENGES_PRIMES_ENABLED = "false";
    expect(await relancerConstat(CH)).toMatchObject({ ok: false, code: "eteint" });
    expect(h.constats).toHaveLength(0);
  });

  it("refuse un identifiant illisible", async () => {
    expect(await relancerConstat("pas-un-uuid")).toMatchObject({ ok: false, code: "inconnu" });
    expect(h.constats).toHaveLength(0);
  });

  it("ne traite que le challenge demandé, rend le nombre de primes créées et trace le geste", async () => {
    expect(await relancerConstat(CH)).toEqual({ ok: true, creees: 2 });
    expect(h.constats).toHaveLength(1);
    expect(h.constats[0]![1]).toEqual({ challengeId: CH });
    expect(h.journal[0]).toMatchObject({ action: "challenge.constat_relance" });
  });
});
