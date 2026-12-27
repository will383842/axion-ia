// @vitest-environment node
/** `/fr/fr/x` mène à la même page finale que `/fr/x`, en une seule redirection. */
import { NextRequest } from "next/server";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { listerRedirectionsLegacy } from "@/lib/legacy-redirects";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("page", { status: 200 }),
}));

import proxy from "@/proxy";
import nextConfig from "../../../next.config";

// Le proxy lit la liste des articles retirés : jamais d'appel réseau depuis les tests.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
});
afterEach(() => vi.unstubAllGlobals());

const ev = { waitUntil: () => undefined } as never;
type Regle = { source: string; destination: string; has?: unknown; missing?: unknown };
let regles: { correspond: ReturnType<typeof getPathMatch>; destination: string }[] = [];

beforeAll(async () => {
  regles = ((await nextConfig.redirects!()) as Regle[])
    .filter((r) => !r.has && !r.missing)
    .map((r) => ({
      correspond: getPathMatch(r.source, { removeUnnamedParams: true, strict: true }),
      destination: r.destination,
    }));
});

/** Un saut du site : `next.config` d'abord, puis le proxy. `null` : la page est servie. */
async function saut(url: URL): Promise<URL | null> {
  for (const r of regles) {
    const params = r.correspond(url.pathname) as false | Record<string, string | string[]>;
    if (params === false) continue;
    // Comme Next : un paramètre vide ne laisse pas de barre finale.
    const cible = r.destination
      .replace(/:(\w+)[*+]?/g, (_t, n: string) => [params[n] ?? ""].flat().join("/"))
      .replace(/(?<=.)\/$/, "");
    const suivante = new URL(cible, url);
    if (!suivante.search) suivante.search = url.search;
    return suivante;
  }
  // Le `matcher` du proxy exclut `/api/*`.
  if (url.pathname.startsWith("/api/")) return null;
  const res = (await proxy(new NextRequest(url), ev)) as Response;
  const location = res.headers.get("location");
  return location ? new URL(location) : null;
}

async function suivre(chemin: string): Promise<{ arrivee: string; sauts: number }> {
  let url = new URL(chemin, "https://axion-ia.com");
  let sauts = 0;
  for (let suivant = await saut(url); suivant && sauts < 8; suivant = await saut(url)) {
    url = suivant;
    sauts += 1;
  }
  return { arrivee: url.pathname + url.search, sauts };
}

const EXEMPLES: readonly string[] = [
  "/interventions/par-ville/roanne",
  "/implantations/auvergne-rhone-alpes/roanne/audits",
  "/implantations/auvergne-rhone-alpes/lyon/audits",
  "/interventions/par-ville/lyon",
  "/devenir-commercial-ia/paris",
  "/devenir-commercial-ia/candidature",
  "/blog/page/3?utm_source=a",
  "/blog?page=3&utm_source=a",
  "/pour/eti",
  "/audit/strategique-eti",
  "/presse/methode-axionia-quatre-etapes",
  "/observatoire-ia/participer",
  ...listerRedirectionsLegacy().map(([source]) => source),
];

describe("/fr/fr/x et /fr/x : même page finale", () => {
  it.each(EXEMPLES)("%s", async (x) => {
    const simple = await suivre(`/fr${x}`);
    const double = await suivre(`/fr/fr${x}`);
    expect(double.arrivee).toBe(simple.arrivee);
    expect(double.sauts).toBe(1);
  });

  it("toutes les sources `/fr/…` et `/:locale(fr|en)/…` de next.config", async () => {
    const sources = ((await nextConfig.redirects!()) as Regle[])
      .filter((r) => !r.has && !r.missing)
      .map((r) => r.source.replace(/^\/:locale\(fr\|en\)\//, "/fr/"))
      .filter((s) => s.startsWith("/fr/"))
      .map((s) => s.slice(3))
      // Paramètres remplis, puis reste `:x*` laissé vide.
      .flatMap((s) => [s, s.replace(/\/:\w+\*$/, "")])
      .map((s) => s.replace(/:\w+[*+]?/g, "exemple"))
      .filter((s) => !s.includes("("));
    expect(sources.length).toBeGreaterThan(50);
    expect(sources).toContain("/facebook");
    const ecarts: string[] = [];
    for (const x of new Set(sources)) {
      const simple = await suivre(`/fr${x}`);
      const double = await suivre(`/fr/fr${x}`);
      if (double.arrivee !== simple.arrivee || double.sauts > 1)
        ecarts.push(`${x} : ${simple.arrivee} / ${double.arrivee} (${double.sauts} sauts)`);
      // Sortie du code testé, sans le remplacement recopié dans `saut()`.
      const calculee = await saut(new URL(`/fr/fr${x}`, "https://axion-ia.com"));
      if (calculee && calculee.pathname !== "/" && calculee.pathname.endsWith("/"))
        ecarts.push(`${x} : barre finale dans ${calculee.pathname}`);
    }
    expect(ecarts).toEqual([]);
  });
});
