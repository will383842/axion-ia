// @vitest-environment node
/**
 * Les listes de pages importantes du code (envoi aux moteurs, PageSpeed, inspection, Lighthouse, E2E) ne
 * visent jamais une adresse redirigée. La présence au plan du site des pages envoyées aux moteurs est
 * tenue par `src/app/__tests__/sitemap-pages-strategiques.spec.ts`.
 *
 * Constat du 25/12/2026 : `/fr/interventions` (308 vers `/fr/formations`) partait aux moteurs à chaque
 * mise en ligne. Les redirections sont lues là où le site les applique : les règles réelles de
 * `next.config.ts`, puis le vrai `proxy()`, exécuté.
 */
import { readFileSync } from "node:fs";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { NextRequest } from "next/server";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { CHEMINS_NOTIFIES } from "@/lib/indexnow-chemins";
import { STRATEGIC_PATHS } from "@/lib/seo/indexnow-chemins";
import { _internals } from "@/server/queue/workers/content-psi-monitor-worker";
import { PAGES_STRATEGIQUES } from "@/server/seo-pilotage/inspection/priorites";
import nextConfig from "../../../next.config";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/server/content-gen/shared/content-gen-alerts", () => ({ alertWebVitalsBulk: vi.fn() }));
vi.mock("@/server/content-gen/config-store", () => ({ readKillSwitchFailSafe: vi.fn() }));
// Seuls next-auth et le routage next-intl sont remplacés : tout le reste du proxy tourne pour de vrai.
vi.mock("next-auth", () => ({
  default: () => ({
    auth: (suite: (r: unknown) => unknown) => async (r: NextRequest) =>
      suite(Object.assign(r, { auth: null })),
  }),
}));
vi.mock("next-intl/middleware", async () => {
  const { NextResponse } = await import("next/server");
  return { default: () => () => NextResponse.next() };
});

const lighthouse = JSON.parse(readFileSync("lighthouserc.json", "utf8")) as {
  ci: { collect: { url: string[] } };
};

/** Chemins `/fr…` écrits dans un script ou une spec qui n'exporte pas sa liste. */
const cheminsDuFichier = (fichier: string) =>
  [...readFileSync(fichier, "utf8").matchAll(/["`](?:\$\{BASE\})?(\/fr(?:\/[\w-]+)*)["`]/g)].map(
    (m) => m[1] ?? "",
  );

const LISTES: Readonly<Record<string, readonly string[]>> = {
  "STRATEGIC_PATHS (envoi à chaque mise en ligne)": STRATEGIC_PATHS.map(
    (p) => `/fr${p === "/" ? "" : p}`,
  ),
  "CHEMINS_NOTIFIES (bouton de la console)": CHEMINS_NOTIFIES,
  "TARGET_URLS (PageSpeed du lundi)": _internals.TARGET_URLS.map((u) => new URL(u).pathname),
  "PAGES_STRATEGIQUES (inspection Google)": PAGES_STRATEGIQUES,
  "lighthouserc.json": lighthouse.ci.collect.url.map((u) => new URL(u).pathname),
  ...Object.fromEntries(
    [
      "scripts/seo-crawl-sample.ts",
      "scripts/load-test-sprint-a.js",
      "tests/e2e/a11y.spec.ts",
      "tests/e2e/perfection-extreme.spec.ts",
    ].map((f) => [f, cheminsDuFichier(f)]),
  ),
};

type Regle = { source: string; destination: string; has?: unknown; missing?: unknown };
let regles: Array<{ destination: string; correspond: (chemin: string) => unknown }> = [];

/** Destination de la redirection servie pour ce chemin ; `null` si la page est servie telle quelle. */
async function redirection(chemin: string): Promise<string | null> {
  const regle = regles.find((r) => r.correspond(chemin));
  if (regle) return regle.destination;
  const { default: proxy } = await import("@/proxy");
  const res = await proxy(new NextRequest(`https://axion-ia.com${chemin}`), {} as never);
  return res?.headers.get("location") ?? null;
}

// Le proxy lit la liste des articles retirés : jamais d'appel réseau depuis les tests.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
});
afterEach(() => vi.unstubAllGlobals());

beforeAll(async () => {
  regles = ((await nextConfig.redirects!()) as Regle[])
    .filter((r) => !r.has && !r.missing)
    .map((r) => ({
      destination: r.destination,
      correspond: getPathMatch(r.source, { strict: true, removeUnnamedParams: true }),
    }));
}, 60_000);

describe("listes de pages importantes", () => {
  it("témoins : la lecture des redirections voit les deux couches (configuration et proxy)", async () => {
    expect(await redirection("/fr/interventions")).toBe("/fr/formations");
    expect(await redirection("/fr/pour/eti")).toContain("/fr");
    expect(await redirection("/fr/formations")).toBeNull();
  });

  it.each(Object.entries(LISTES))("%s : aucune adresse redirigée", async (_nom, chemins) => {
    expect(chemins.length).toBeGreaterThan(0);
    const fautes: string[] = [];
    for (const c of chemins) {
      const cible = await redirection(c);
      if (cible) fautes.push(`${c} → ${cible}`);
    }
    expect(fautes).toEqual([]);
  });
});
