// @vitest-environment node
/** `/fr/fr/…` et `/FR/…` : une seule 301 jusqu'à la destination finale, paramètres conservés. */
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({ default: () => ({ auth: (h: unknown) => h }) }));
vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("page", { status: 200 }),
}));

const seo = vi.hoisted(() => ({ cible: null as string | null }));
vi.mock("@/lib/seo/redirections-edge", () => ({
  cibleRedirectionSeo: (p: string) => (p === "/fr/blog/ancien" ? seo.cible : null),
}));

import proxy from "@/proxy";

// Le proxy lit la liste des articles retirés : jamais d'appel réseau depuis les tests.
beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("")),
  );
});
afterEach(() => vi.unstubAllGlobals());

const ev = { waitUntil: () => undefined } as never;
const appeler = async (chemin: string) =>
  (await proxy(new NextRequest(`https://axion-ia.com${chemin}`), ev)) as Response;

describe("proxy : préfixe de langue doublé ou en majuscules", () => {
  it.each([
    ["/fr/fr", "/fr"],
    ["/fr/fr/blog/x", "/fr/blog/x"],
    ["/fr/fr/fr/blog/x", "/fr/blog/x"],
    ["/FR", "/fr"],
    ["/FR/blog/x", "/fr/blog/x"],
    ["/Fr/blog/x", "/fr/blog/x"],
    ["/fr/FR/blog/x", "/fr/blog/x"],
    ["/fr/fr/blog/x?utm_source=a&b=1", "/fr/blog/x?utm_source=a&b=1"],
    ["/FR/blog?page=2&b=1", "/fr/blog/page/2?b=1"],
    // Destination finale tout de suite : aucune chaîne.
    ["/fr/fr/interventions", "/fr/formations"],
    ["/fr/fr/blog/audit-ia-grenoble-guide", "/fr/blog/cabinet-audit-ia-grenoble-faq"],
    ["/fr/fr/blog/auteur/manon", "/fr/equipe/williams"],
  ])("%s → 301 %s", async (depart, arrivee) => {
    const res = await appeler(depart);
    expect(res.status).toBe(301);
    const l = new URL(res.headers.get("location") ?? "");
    expect(l.pathname + l.search).toBe(arrivee);
  });

  it.each([
    // Paramètres gardés sur une page de blog déjà paginée.
    ["/fr/fr/blog/page/3?utm_source=a", "/fr/blog/page/3?utm_source=a"],
    // Les règles de `next.config` passent avant tout : ville retirée en un saut.
    ["/fr/fr/interventions/par-ville/roanne", "/fr/formations/par-ville/lyon"],
    ["/fr/fr/implantations/auvergne-rhone-alpes/roanne/audits", "/fr/audit/par-ville/lyon"],
    // Règle 0ter.
    ["/fr/fr/devenir-commercial-ia/paris?a=1", "/fr/devenir-commercial-ia?a=1"],
    ["/fr/fr/devenir-commercial-ia/candidature", "/fr/devenir-commercial-ia/candidature"],
    ["/fr/fr/", "/fr"],
    // Règle `:rest*` avec un reste vide : aucune barre finale.
    ["/fr/fr/facebook", "/fr/apporteur-affaires"],
    ["/FR/facebook", "/fr/apporteur-affaires"],
  ])("%s → 301 %s", async (depart, arrivee) => {
    const res = await appeler(depart);
    expect(res.status).toBe(301);
    const l = new URL(res.headers.get("location") ?? "");
    expect(l.pathname + l.search).toBe(arrivee);
  });

  it("redirection SEO annulable : cache court, comme en direct", async () => {
    seo.cible = "/fr/blog/nouveau";
    for (const depart of ["/fr/fr/blog/ancien", "/fr/blog/ancien"]) {
      const res = await appeler(depart);
      expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/fr/blog/nouveau");
      expect(res.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    }
    seo.cible = null;
  });

  it("sans redirection SEO : aucun en-tête de cache ajouté", async () => {
    expect((await appeler("/fr/fr/blog/x")).headers.get("cache-control")).toBeNull();
  });

  // Comportement constaté, non modifié : `/en/*` garde sa règle (un second saut suit).
  it("/en/fr/x → 301 /fr/fr/x", async () => {
    const res = await appeler("/en/fr/x");
    expect(res.status).toBe(301);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/fr/fr/x");
  });

  it.each(["/fr/fr//hote.example", "/FR//hote.example", "/fr/fr/%2F%2Fhote.example"])(
    "%s : reste sur le site",
    async (depart) => {
      const res = await appeler(depart);
      expect(new URL(res.headers.get("location") ?? "").host).toBe("axion-ia.com");
    },
  );

  it("/en/x : règle inchangée (301 vers le FR)", async () => {
    const res = await appeler("/en/x");
    expect(res.status).toBe(301);
    expect(new URL(res.headers.get("location") ?? "").pathname).toBe("/fr/x");
  });

  it.each(["/fr", "/fr/x", "/fr/blog/fr/fr", "/fr/x/fr/fr/y", "/fr/france-ia", "/fr/freelance"])(
    "%s n'est pas touchée",
    async (chemin) => {
      expect((await appeler(chemin)).status).toBe(200);
    },
  );
});
