// L13 — le jeton d'export RGPD ne sert qu'une fois (jti consommé avant la collecte).
import { beforeEach, describe, expect, it, vi } from "vitest";

const store = new Map<string, string>();
const etat = { redisEnPanne: false, collectes: 0, rateLimits: 0 };

vi.mock("@/lib/redis", () => ({
  redis: {
    set: async (k: string, v: string, ..._o: unknown[]) => {
      if (etat.redisEnPanne) throw new Error("redis down");
      if (store.has(k)) return null;
      store.set(k, v);
      return "OK";
    },
  },
}));
vi.mock("@/lib/gdpr-token", () => ({
  verifyGdprToken: async (t: string) =>
    t.startsWith("bon")
      ? { ok: true, email: "a@b.fr", jti: "abcdef012345abcdef012345" }
      : { ok: false, reason: "bad_signature" },
}));
vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => {
    etat.rateLimits++;
    return { allowed: true };
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () => ({
        findMany: async () => {
          etat.collectes++;
          throw new Error("collecte atteinte");
        },
      }),
    },
  ),
}));

import { POST } from "./route";

function req(token: string) {
  return new Request("http://x/api/gdpr-export", {
    method: "POST",
    body: JSON.stringify({ email: "a@b.fr", token: "bon".padEnd(30, "x") && token }),
  }) as never;
}
const BON = "bon" + "x".repeat(30);

async function poster(token: string) {
  try {
    return (await POST(req(token))).status;
  } catch {
    return 500; // la collecte simulée lève : on a bien dépassé la garde
  }
}

describe("export RGPD — jeton à usage unique", () => {
  beforeEach(() => {
    store.clear();
    Object.assign(etat, { redisEnPanne: false, collectes: 0, rateLimits: 0 });
  });

  it("refuse (409) un second POST avec le même jeton, sans collecter", async () => {
    await poster(BON);
    expect(etat.collectes).toBe(1);
    expect(await poster(BON)).toBe(409);
    expect(etat.collectes).toBe(1);
  });

  it("refuse (503) si Redis est en panne, sans collecter", async () => {
    etat.redisEnPanne = true;
    expect(await poster(BON)).toBe(503);
    expect(etat.collectes).toBe(0);
  });

  it("ne consomme pas l'essai de rate-limit sur un faux jeton", async () => {
    expect(await poster("faux" + "x".repeat(30))).toBe(401);
    expect(etat.rateLimits).toBe(0);
  });
});
