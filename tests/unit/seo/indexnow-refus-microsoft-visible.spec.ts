/**
 * Tests — le refus de Microsoft par IndexNow se VOIT (audit GEO du 2026-11-11).
 *
 * `api.indexnow.org` renvoie 403 pour ce domaine ; la cascade bascule sur Yandex et le
 * lot passait « OK » en silence. Le cron émet désormais une annotation `::warning::`,
 * sans échouer (il est indépendant du déploiement).
 */

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  ENDPOINT_BING,
  ENDPOINT_MICROSOFT,
  alerteRefusMicrosoft,
} from "../../../scripts/daily-indexnow-resubmit";

const magasinRedis = new Set<string>();
const sendTelegram = vi.fn(async (_m: { tag: string; body: string }) => true);
vi.mock("@/lib/telegram", () => ({
  sendTelegram: (m: { tag: string; body: string }) => sendTelegram(m),
}));
vi.mock("@/lib/redis", () => ({
  redis: {
    set: vi.fn(async (cle: string) => {
      if (magasinRedis.has(cle)) return null;
      magasinRedis.add(cle);
      return "OK";
    }),
  },
}));

import { ENDPOINTS, signalerAuxMoteurs, submitToIndexNow } from "@/lib/indexnow";
import { reinitialiserAntiBruit } from "@/lib/seo/signalement-moteurs";

const ROOT = path.resolve(__dirname, "../../..");
const HOST = "axion-ia.com";
// Clé fictive, en toutes lettres (gitleaks signale les hexadécimaux de 32 caractères).
const CLE = "cle-fictive-indexnow-non-secrete";
const URLS = ["https://axion-ia.com/fr/essai"];
const BING = "https://www.bing.com/indexnow";
const YANDEX = "https://yandex.com/indexnow";
const ENV = { ...process.env };

const e403 = (endpoint: string) => ({
  endpoint,
  statut: 403,
  type: "refus-4xx" as const,
  errorCode: "UserForbiddedToAccessSite",
});

describe("alerteRefusMicrosoft", () => {
  it("Microsoft accepte : aucune alerte", () => {
    expect(
      alerteRefusMicrosoft(
        { accepted: ENDPOINT_MICROSOFT, attempts: [`${ENDPOINT_MICROSOFT} → 200 OK`] },
        12,
        true,
      ),
    ).toBeNull();
  });

  it("Microsoft refuse, Yandex accepte : annotation ::warning:: qui nomme le 403", () => {
    const alerte = alerteRefusMicrosoft(
      {
        accepted: "https://yandex.com/indexnow",
        attempts: [
          `${ENDPOINT_MICROSOFT} → 403 Forbidden UserForbiddedToAccessSite`,
          "https://yandex.com/indexnow → 202 OK",
        ],
        echecs: [e403(ENDPOINT_MICROSOFT)],
      },
      12,
      true,
    );
    expect(alerte).toMatch(/^::warning title=IndexNow Microsoft refuse::/);
    expect(alerte).toContain("403");
    expect(alerte).toContain("accepté par https://yandex.com/indexnow");
  });

  it("agrégateur seul en 403, Yandex accepte : n'accuse ni Bing ni Copilot", () => {
    const alerte = alerteRefusMicrosoft(
      { accepted: "https://yandex.com/indexnow", attempts: [], echecs: [e403(ENDPOINT_MICROSOFT)] },
      12,
      true,
    );
    expect(alerte).toContain("L'agrégateur IndexNow refuse");
    expect(alerte).not.toContain("Microsoft (Bing, Copilot) refuse");
  });

  it("api 403 + bing 200 : l'agrégateur refuse, Bing direct accepte, jamais « Bing refuse »", () => {
    const alerte = alerteRefusMicrosoft(
      { accepted: ENDPOINT_BING, attempts: [], echecs: [e403(ENDPOINT_MICROSOFT)] },
      12,
      true,
    );
    expect(alerte).toContain("L'agrégateur IndexNow refuse");
    expect(alerte).toContain("Bing direct accepte");
    expect(alerte).not.toContain("Microsoft (Bing, Copilot) refuse");
  });

  it("api 202 + bing 403 : avertissement qui nomme www.bing.com", () => {
    const alerte = alerteRefusMicrosoft(
      { accepted: ENDPOINT_MICROSOFT, attempts: [], echecs: [e403(ENDPOINT_BING)] },
      12,
      true,
    );
    expect(alerte).toMatch(/^::warning/);
    expect(alerte).toContain(`${ENDPOINT_BING} → 403`);
  });

  it("www.bing.com répond 403 : avertissement, même si un autre point d'accès accepte", () => {
    const alerte = alerteRefusMicrosoft(
      {
        accepted: ENDPOINT_MICROSOFT,
        attempts: [],
        echecs: [e403(ENDPOINT_BING)],
      },
      12,
      true,
    );
    expect(alerte).toMatch(/^::warning/);
    expect(alerte).toContain(`${ENDPOINT_BING} → 403`);
  });

  it("hors GitHub Actions : message lisible, sans syntaxe d'annotation", () => {
    const alerte = alerteRefusMicrosoft(
      {
        accepted: null,
        attempts: [`${ENDPOINT_MICROSOFT} → 403 Forbidden`],
        echecs: [e403(ENDPOINT_MICROSOFT)],
      },
      3,
      false,
    );
    expect(alerte).not.toMatch(/^::/);
    expect(alerte).toContain("aucun point d'accès n'a accepté");
  });

  it("l'endpoint surveillé est bien le premier de la cascade de src/lib/indexnow.ts", () => {
    const lib = readFileSync(path.join(ROOT, "src/lib/indexnow.ts"), "utf8");
    const premier = lib.match(/const ENDPOINTS = \[\s*"([^"]+)"/)?.[1];
    expect(premier).toBe(ENDPOINT_MICROSOFT);
  });
});

describe("workflow daily-indexnow-resubmit", () => {
  const wf = readFileSync(path.join(ROOT, ".github/workflows/daily-indexnow-resubmit.yml"), "utf8");

  it("ne référence aucun secret autre qu'INDEXNOW_KEY et BING_WMT_API_KEY (API Bing directe)", () => {
    const secrets = [...wf.matchAll(/secrets\.([A-Z0-9_]+)/g)].map((m) => m[1]);
    expect(new Set(secrets)).toEqual(new Set(["INDEXNOW_KEY", "BING_WMT_API_KEY"]));
  });

  it("documente l'annotation du refus Microsoft", () => {
    expect(wf).toMatch(/IndexNow Microsoft refuse/);
  });
});

describe("cascade IndexNow — ordre et 202", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("ordre des ENDPOINTS verrouillé", () => {
    expect([...ENDPOINTS]).toEqual([
      "https://api.indexnow.org/indexnow",
      "https://www.bing.com/indexnow",
      "https://yandex.com/indexnow",
      "https://search.seznam.cz/indexnow",
      "https://searchadvisor.naver.com/indexnow",
    ]);
  });

  it("un 202 d'un autre endpoint déclenche une tentative www.bing.com, une seule fois", async () => {
    const appels: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      appels.push(url);
      if (url === BING)
        return new Response('{"errorCode":"UserForbiddedToAccessSite"}', { status: 403 });
      if (url === YANDEX) return new Response("", { status: 202 });
      return new Response("refus", { status: 403 });
    });
    const r = await submitToIndexNow(HOST, CLE, URLS);
    expect(r.accepted).toBe(YANDEX);
    expect(appels.filter((u) => u === BING)).toHaveLength(1);
    expect(r.journal?.[1]).toEqual({
      endpoint: BING,
      statut: 403,
      errorCode: "UserForbiddedToAccessSite",
    });
  });

  it("202 dès le premier endpoint : www.bing.com est tenté ensuite", async () => {
    const appels: string[] = [];
    vi.stubGlobal("fetch", async (url: string) => {
      appels.push(url);
      return new Response("", { status: 202 });
    });
    const r = await submitToIndexNow(HOST, CLE, URLS);
    expect(r.accepted).toBe("https://api.indexnow.org/indexnow");
    expect(appels).toEqual(["https://api.indexnow.org/indexnow", BING]);
  });

  it("un 200 s'arrête là, sans tentative bing", async () => {
    const f = vi.fn(async () => new Response("", { status: 200 }));
    vi.stubGlobal("fetch", f);
    await submitToIndexNow(HOST, CLE, URLS);
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("submitToIndexNow — délai et masquage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("délai d'expiration de 15 s par défaut", async () => {
    const delais: number[] = [];
    const vrai = globalThis.setTimeout;
    vi.stubGlobal("setTimeout", ((f: () => void, ms?: number) => {
      if (ms === 15_000) delais.push(ms);
      return vrai(f, ms);
    }) as typeof setTimeout);
    vi.stubGlobal("fetch", async () => new Response("", { status: 200 }));
    await submitToIndexNow(HOST, CLE, URLS);
    expect(delais).toEqual([15_000]);
  });

  it("une clé à cheval sur la coupure de 160 caractères est masquée", async () => {
    const corps = "x".repeat(150) + CLE + "fin";
    vi.stubGlobal("fetch", async () => new Response(corps, { status: 500 }));
    const r = await submitToIndexNow(HOST, CLE, URLS);
    const tout = r.attempts.join("\n");
    expect(tout).not.toContain(CLE);
    expect(tout).not.toContain(CLE.slice(0, 8));
  });
});

describe("alerte microsoft-refus", () => {
  let sorties: string[];
  beforeEach(() => {
    magasinRedis.clear();
    reinitialiserAntiBruit();
    sendTelegram.mockClear();
    sorties = [];
    process.env = { ...ENV };
    delete process.env["BULLMQ_DISABLED"];
    delete process.env["NEXT_PHASE"];
    process.env["REDIS_URL"] = "redis://localhost:6379";
    process.env["DATABASE_URL"] = "postgresql://u:p@localhost:5432/d";
    for (const m of ["error", "warn", "log", "info"] as const) {
      vi.spyOn(console, m).mockImplementation((...a: unknown[]) => {
        sorties.push(a.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join(" "));
      });
    }
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    process.env = { ...ENV };
  });

  const reseau = (parUrl: (u: string) => number) =>
    vi.stubGlobal("fetch", async (u: string) => {
      const st = parUrl(u);
      return new Response(st < 300 ? "" : `{"errorCode":"E${st}","echo":"${CLE}"}`, { status: st });
    });
  const corps = () => sendTelegram.mock.calls.map((c) => c[0].body);

  it("403 Microsoft seul (Yandex accepte) → alerte microsoft-refus", async () => {
    reseau((u) => (u === YANDEX ? 202 : 403));
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    expect(corps()).toHaveLength(1);
    expect(corps()[0]).toContain("microsoft-refus");
    expect(corps()[0]).toContain("par jour");
  });

  it("api 403 + bing 200 → aucune alerte microsoft-refus", async () => {
    reseau((u) => (u === BING ? 200 : 403));
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    expect(corps().join("")).not.toContain("microsoft-refus");
  });

  it("403 + Yandex 5xx → alerte 5xx ET alerte microsoft-refus", async () => {
    reseau((u) => (u === YANDEX ? 503 : 403));
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    const tout = corps().join("\n");
    expect(tout).toContain("erreur-5xx");
    expect(tout).toContain("microsoft-refus");
  });

  it("au plus une alerte microsoft-refus par jour", async () => {
    reseau((u) => (u === YANDEX ? 202 : 403));
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    expect(corps()).toHaveLength(1);
  });

  it("aucun refus Microsoft → aucune alerte microsoft-refus", async () => {
    reseau(() => 200);
    await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    expect(corps().join("")).not.toContain("microsoft-refus");
  });

  it("aucune sortie (journal, alerte, résultat) ne contient la clé fictive", async () => {
    reseau((u) => (u === YANDEX ? 503 : 403));
    const r = await signalerAuxMoteurs(HOST, CLE, URLS, "test", { bing: "repli" });
    const tout = [...sorties, ...corps(), JSON.stringify(r)].join("\n");
    expect(tout).not.toContain(CLE);
  });
});
