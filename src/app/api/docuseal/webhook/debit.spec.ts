// @vitest-environment node
/** Débit de l'entrée DocuSeal : rafale acceptée, plafond, panne du compteur. */
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Redis de poche : juste les commandes de `@/lib/rate-limit`, qui tourne pour de vrai. */
const h = vi.hoisted(() => {
  const ensembles = new Map<string, Set<string>>();
  const etat = { panne: false };
  const redis = {
    pipeline() {
      const suite: Array<() => unknown> = [];
      const pipe = {
        zremrangebyscore: () => (suite.push(() => 0), pipe),
        zadd: (cle: string, _score: number, membre: string) => (
          suite.push(() => {
            const e = ensembles.get(cle) ?? new Set<string>();
            ensembles.set(cle, e.add(membre));
            return 1;
          }),
          pipe
        ),
        zcard: (cle: string) => (suite.push(() => ensembles.get(cle)?.size ?? 0), pipe),
        pexpire: () => (suite.push(() => 1), pipe),
        exec: async () => {
          if (etat.panne) throw new Error("redis indisponible");
          return suite.map((f) => [null, f()]);
        },
      };
      return pipe;
    },
    zrem: async (cle: string, membre: string) => ensembles.get(cle)?.delete(membre),
  };
  return { ensembles, etat, redis };
});

vi.mock("@/lib/redis", () => ({ redis: h.redis }));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
const signature = vi.hoisted(() => ({ valide: true }));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    docusealWebhookEvent: {
      create: async () => ({ id: "w1" }),
      update: async () => ({}),
    },
  },
}));
vi.mock("@/lib/telegram", () => ({ sendTelegram: vi.fn(async () => undefined) }));
vi.mock("@/lib/docuseal", () => ({
  isDocusealWebhookConfigured: () => true,
  verifyWebhookSignature: () => signature.valide,
  parseWebhookPayload: () => ({
    eventId: "e1",
    eventType: "form.viewed",
    submissionId: "s1",
    metadata: {},
    raw: {},
  }),
}));

import { POST } from "./route";

const requete = (ip: string) =>
  new Request("http://x.test/api/docuseal/webhook", {
    method: "POST",
    headers: { "x-real-ip": ip },
    body: "{}",
  }) as never;

beforeEach(() => {
  h.ensembles.clear();
  h.etat.panne = false;
  signature.valide = true;
});

describe("débit du webhook DocuSeal", () => {
  it("accepte une rafale, puis répond 429 au-delà du plafond", async () => {
    for (let i = 0; i < 600; i++) {
      expect((await POST(requete("203.0.113.1"))).status).toBe(200);
    }
    const refus = await POST(requete("203.0.113.1"));
    expect(refus.status).toBe(429);
    expect(refus.headers.get("retry-after")).toBe("60");
    expect((await POST(requete("203.0.113.2"))).status).toBe(200);
  });

  it("compteur en panne : l'appel signé passe, la signature reste exigée", async () => {
    h.etat.panne = true;
    expect((await POST(requete("203.0.113.1"))).status).toBe(200);
    signature.valide = false;
    expect((await POST(requete("203.0.113.1"))).status).toBe(401);
  });
});
