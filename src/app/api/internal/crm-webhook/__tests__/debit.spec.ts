// @vitest-environment node
/** Débit des trois entrées du CRM : rafale acceptée, plafond, panne du compteur. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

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
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/crm-sync/retour-dossier", () => ({
  parseRetourDossier: () => ({}),
  appliquerRetourDossier: async () => "applied",
}));
vi.mock("@/server/crm-sync/retour-reseau", () => ({
  lireChangementReseau: () => ({}),
  lireConsentementReseau: () => ({}),
  estConsentementReseau: () => true,
  appliquerRetourReseau: async () => "applied",
}));
vi.mock("@/server/crm-sync/config", async (original) => ({
  ...(await original<typeof import("@/server/crm-sync/config")>()),
  isCrmInboundDossierEnabled: () => true,
  isCrmInboundReseauEnabled: () => true,
}));

import { POST as dossier } from "../../crm-dossier-webhook/route";
import { POST as reseau } from "../../crm-reseau-webhook/route";
import { signInboundBody } from "@/server/crm-sync/inbound";
import { POST as consentements } from "../route";

const SECRET = "secret-de-test-debit";
const OLD_ENV = { ...process.env };

function requete(ip: string, signe = true): Request {
  const body = "{}";
  const ts = Math.floor(Date.now() / 1000).toString();
  return new Request("http://x.test/api/internal/crm", {
    method: "POST",
    headers: {
      "x-real-ip": ip,
      "x-crm-timestamp": ts,
      "x-crm-signature": signe ? signInboundBody(SECRET, ts, body) : "0".repeat(64),
    },
    body,
  });
}

beforeEach(() => {
  h.ensembles.clear();
  h.etat.panne = false;
  process.env.SITE_SYNC_HMAC_SECRET = SECRET;
});

afterEach(() => {
  process.env = { ...OLD_ENV };
});

describe.each([
  ["crm-webhook", consentements],
  ["crm-dossier-webhook", dossier],
  ["crm-reseau-webhook", reseau],
])("%s", (_nom, POST) => {
  it("accepte une rafale signée, puis répond 429 au-delà du plafond", async () => {
    for (let i = 0; i < 1200; i++) {
      expect((await POST(requete("203.0.113.1"))).status).toBe(200);
    }
    const refus = await POST(requete("203.0.113.1"));
    expect(refus.status).toBe(429);
    expect(refus.headers.get("retry-after")).toBe("60");
    // Le compteur est propre à chaque origine.
    expect((await POST(requete("203.0.113.2"))).status).toBe(200);
  });

  it("compteur en panne : l'appel signé passe, la signature reste exigée", async () => {
    h.etat.panne = true;
    expect((await POST(requete("203.0.113.1"))).status).toBe(200);
    expect((await POST(requete("203.0.113.1", false))).status).toBe(401);
  });
});
