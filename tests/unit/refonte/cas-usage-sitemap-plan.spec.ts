/**
 * « Ce que l'IA fait pour vous » : sitemap et plan du site suivent les clés d'interrupteur (éteinte = absent,
 * allumée = présent, jamais d'URL EN), et les deux clés qui se renvoient des liens ne divergent jamais.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

import { REFONTE } from "@/lib/refonte/pages";
import { SITE_URL } from "@/lib/seo";

type Etat = "ancienne" | "nouvelle";

async function charger(hub: Etat, cas: Etat) {
  vi.resetModules();
  vi.doMock("@/lib/refonte/pages", async () => {
    const reel = await vi.importActual<typeof import("@/lib/refonte/pages")>("@/lib/refonte/pages");
    return {
      ...reel,
      REFONTE: {
        ...reel.REFONTE,
        pages: { ...reel.REFONTE.pages, "cas-usage-hub": hub, "cas-usage": cas },
      },
    };
  });
  const { casUsageEntries } = await import("@/app/sitemap");
  const plan = await import("@/app/[locale]/plan-du-site/_v2027/contenu-2027");
  const urls = casUsageEntries().map((e) => e.url);
  const liens = plan.RUBRIQUES.flatMap((r) => r.liens.map((l) => l.href)).filter((h) =>
    h.startsWith("/fr/ce-que-l-ia-fait"),
  );
  return { urls, liens };
}

afterEach(() => vi.doUnmock("@/lib/refonte/pages"));

const HUB = `${SITE_URL}/fr/ce-que-l-ia-fait`;

describe("cas d'usage : sitemap et plan du site", () => {
  it("les deux clés de la famille ont toujours la même valeur (les pages se renvoient des liens)", () => {
    expect(REFONTE.pages["cas-usage-hub"]).toBe(REFONTE.pages["cas-usage"]);
  });

  it("clés éteintes : aucune des quatre pages au sitemap ni au plan du site", async () => {
    const { urls, liens } = await charger("ancienne", "ancienne");
    expect(urls).toEqual([]);
    expect(liens).toEqual([]);
  });

  it("clés allumées : le hub et les trois cas y sont, en français seulement", async () => {
    const { urls, liens } = await charger("nouvelle", "nouvelle");
    expect(urls).toEqual([
      HUB,
      `${HUB}/trier-les-e-mails`,
      `${HUB}/veille-appels-d-offres`,
      `${HUB}/tableaux-de-bord-sans-excel`,
    ]);
    expect(liens).toHaveLength(4);
    expect(liens[0]).toBe("/fr/ce-que-l-ia-fait");
    for (const u of urls) expect(u).not.toMatch(/\/en(\/|$)/);
    for (const l of liens) expect(l).not.toMatch(/^\/en(\/|$)/);
  });

  it("chaque clé garde son périmètre : le hub seul, ou les cas seuls", async () => {
    const hubSeul = await charger("nouvelle", "ancienne");
    expect(hubSeul.urls).toEqual([HUB]);
    expect(hubSeul.liens).toEqual(["/fr/ce-que-l-ia-fait"]);
    const casSeuls = await charger("ancienne", "nouvelle");
    expect(casSeuls.urls).toHaveLength(3);
    expect(casSeuls.urls).not.toContain(HUB);
    expect(casSeuls.liens).toHaveLength(3);
  });
});
