// @vitest-environment node
/**
 * Durcissement de la collecte RUM (`/api/vitals`). Fige :
 *  2. le corps de requête est borné (413 au-delà, sans tout lire) ;
 *  3. la limite de débit se FERME quand Redis tombe ;
 *  4. les lectures plafonnées de `WebVitalSample` gardent les plus récentes ;
 *  (la purge des ndjson : `tests/unit/rum/vitals-ndjson-purge.spec.ts` ; le consentement : dans `WebVitals-consentement.spec.tsx`).
 * Données inventées.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const checkRateLimit = vi.fn();
const appendVitalsRecord = vi.fn(async () => {});

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: (...a: unknown[]) => checkRateLimit(...a),
}));
vi.mock("@/lib/observability/vitals-store", () => ({
  appendVitalsRecord: (...a: unknown[]) => appendVitalsRecord(...(a as [])),
}));
vi.mock("@/lib/client-ip-core", () => ({ ipDepuisEntetes: () => "198.51.100.7" }));

import { POST } from "@/app/api/vitals/route";
import { lireCorpsBorne, TAILLE_MAX_CORPS_VITALS } from "@/lib/observability/lire-corps-borne";

const MESURE = { id: "v1-essai", name: "LCP", value: 1234, rating: "good", route: "/fr/essai" };

function requete(corps: BodyInit, entetes: Record<string, string> = {}): Request {
  return new Request("https://exemple.test/api/vitals", {
    method: "POST",
    body: corps,
    headers: { "content-type": "application/json", ...entetes },
    // @ts-expect-error — option Node pour un corps en flux
    duplex: "half",
  });
}

function fluxDe(octets: number): ReadableStream<Uint8Array> {
  let restant = octets;
  return new ReadableStream({
    pull(c) {
      if (restant <= 0) return c.close();
      const n = Math.min(1024, restant);
      restant -= n;
      c.enqueue(new Uint8Array(n).fill(97));
    },
  });
}

beforeEach(() => {
  checkRateLimit.mockReset();
  appendVitalsRecord.mockClear();
  checkRateLimit.mockResolvedValue({ allowed: true, panne: false });
});

describe("limite de débit", () => {
  it("se déclare fermée sur panne Redis", async () => {
    await POST(requete(JSON.stringify(MESURE)) as never);
    expect(checkRateLimit).toHaveBeenCalledWith(
      "vitals:198.51.100.7",
      expect.objectContaining({ surPanne: "refuser" }),
    );
  });

  it("Redis en panne : 429 et rien n'est écrit", async () => {
    checkRateLimit.mockResolvedValue({ allowed: false, panne: true });
    const r = await POST(requete(JSON.stringify(MESURE)) as never);
    expect(r.status).toBe(429);
    expect(appendVitalsRecord).not.toHaveBeenCalled();
  });
});

describe("corps borné", () => {
  it("mesure normale : 204 et écrite", async () => {
    const r = await POST(requete(JSON.stringify(MESURE)) as never);
    expect(r.status).toBe(204);
    expect(appendVitalsRecord).toHaveBeenCalledTimes(1);
  });

  it("corps trop gros : 413, rien d'écrit", async () => {
    const gros = JSON.stringify({ ...MESURE, bourrage: "x".repeat(TAILLE_MAX_CORPS_VITALS) });
    const r = await POST(requete(gros) as never);
    expect(r.status).toBe(413);
    expect(appendVitalsRecord).not.toHaveBeenCalled();
  });

  it("Content-Length annoncé trop grand : refusé sans lire", async () => {
    const req = requete("{}", { "content-length": String(10 * 1024 * 1024) });
    expect(await lireCorpsBorne(req, TAILLE_MAX_CORPS_VITALS)).toBeNull();
  });

  it("flux sans Content-Length : la lecture s'arrête au plafond", async () => {
    let lus = 0;
    const source = fluxDe(5 * 1024 * 1024);
    const compteur = source.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(m, c) {
          lus += m.byteLength;
          c.enqueue(m);
        },
      }),
    );
    expect(await lireCorpsBorne(requete(compteur), TAILLE_MAX_CORPS_VITALS)).toBeNull();
    expect(lus).toBeLessThan(64 * 1024);
  });

  it("sous le plafond : texte rendu intact", async () => {
    expect(await lireCorpsBorne(requete('{"a":"é"}'), TAILLE_MAX_CORPS_VITALS)).toBe('{"a":"é"}');
  });
});

describe("lectures plafonnées de WebVitalSample", () => {
  const FICHIERS = [
    "src/app/[locale]/(admin)/[adminPrefix]/web-vitals/page.tsx",
    "src/server/queue/workers/content-web-vitals-monitor-worker.ts",
    "src/server/queue/workers/content-psi-monitor-worker.ts",
  ];
  it.each(FICHIERS)("%s : tout `take` est accompagné d'un orderBy createdAt desc", (f) => {
    const src = readFileSync(path.join(process.cwd(), f), "utf8");
    const appels = src.split("webVitalSample.findMany(").slice(1);
    expect(appels.length).toBeGreaterThan(0);
    for (const appel of appels) {
      const args = appel.slice(0, appel.indexOf("});"));
      if (!/\btake:/.test(args)) continue;
      expect(args).toMatch(/orderBy:\s*\{\s*createdAt:\s*"desc"\s*\}/);
    }
  });
});
