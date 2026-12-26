// F1, test 7 : « Relancer le constat » — rôle le plus élevé seul, interrupteur allumé, un seul challenge.
import { beforeEach, describe, expect, it, vi } from "vitest";

const CH = "5b0c7e0e-6f0e-4d57-9a64-0d9d6b1f4a10";
const h = vi.hoisted(() => ({
  role: "super_admin" as string | undefined,
  constats: [] as Array<[Date, { challengeId?: string }]>,
  journal: [] as Array<Record<string, unknown>>,
  interrompu: null as null | "source" | "technique" | "prix_minimum" | "paliers",
}));

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "adm-1", role: h.role } }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("../challenge-constat", () => ({
  recompterPrime: vi.fn(),
  constaterChallengesAvecEtat: vi.fn(async (d: Date, o: { challengeId?: string }) => {
    h.constats.push([d, o]);
    return { creees: 2, interrompu: h.interrompu };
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
  h.interrompu = null;
});

describe("relancerConstat", () => {
  it("refuse (source) quand le constat est interrompu : pas de faux succès, rien n'est tracé", async () => {
    h.interrompu = "source";
    expect(await relancerConstat(CH)).toMatchObject({ ok: false, code: "constat_source" });
    expect(h.journal).toHaveLength(0);
  });

  // Ces deux passages peuvent mettre une prime à reprendre : ne jamais dire « rien n'a été modifié ».
  it.each(["prix_minimum", "paliers"] as const)(
    "refuse (%s) avec son propre message",
    async (cas) => {
      h.interrompu = cas;
      const r = await relancerConstat(CH);
      expect(r).toMatchObject({ ok: false, code: `constat_${cas}` });
      expect((r as { message: string }).message).toMatch(/passée à reprendre/);
      expect((r as { message: string }).message).not.toMatch(/rien n'a été modifié/i);
      expect(h.journal).toHaveLength(0);
    },
  );

  it("refuse (technique) quand le constat échoue autrement", async () => {
    h.interrompu = "technique";
    expect(await relancerConstat(CH)).toMatchObject({ ok: false, code: "constat_technique" });
    expect(h.journal).toHaveLength(0);
  });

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

describe("relancerConstat : aucun message de validation", () => {
  it.each(["source", "technique", "prix_minimum", "paliers"] as const)(
    "constat interrompu (%s)",
    async (cas) => {
      h.interrompu = cas;
      const r = await relancerConstat(CH);
      expect(r.ok).toBe(false);
      expect((r as { message: string }).message).not.toMatch(/validation impossible/i);
    },
  );
});

describe("page des primes : les codes de la relance ont leur propre texte", () => {
  it("`constat_source` et `constat_technique` ne disent jamais « Validation impossible »", async () => {
    const { readFileSync } = await import("node:fs");
    const page = readFileSync(
      `${__dirname}/../../../app/[locale]/(admin)/[adminPrefix]/apporteurs/challenges/[id]/primes/page.tsx`,
      "utf8",
    );
    for (const code of [
      "constat_source",
      "constat_technique",
      "constat_prix_minimum",
      "constat_paliers",
      "prix_minimum",
    ]) {
      const m = page.match(new RegExp(`${code}:\\s*"([^"]*)"`));
      expect(m, code).not.toBeNull();
      expect(m![1]).not.toMatch(/validation impossible/i);
    }
  });
});
