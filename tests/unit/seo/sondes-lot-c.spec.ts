/** Lot C : R8 (cartes du proxy, 410, écart nouveau), R13 (gabarits), P-sitemap-6 (hubs), relevés d'écran. */
import { describe, expect, it } from "vitest";

import { alertesRedirections } from "@/server/seo-pilotage/alertes/detecteurs";
import { calculerHubsARemettre } from "@/server/seo-pilotage/inventaire/ecart-plan";
import { lireReleveSondes, lirePsiBureau } from "@/server/seo-pilotage/lecture-unique/sondes";
import {
  declarationsDisparues,
  declarationsGalerie,
  declarationsVisibilite,
  sondeRedirectionsDeclarees,
} from "@/server/seo-pilotage/redirections-declarees";
import { gabaritsDeLaSemaine } from "@/server/seo-pilotage/sondes/rendu";
import { TEMOINS } from "@/server/seo-pilotage/donnees-structurees/temoins";

type Rep = { s: number; loc?: string };
const faux = (table: Record<string, Rep>) =>
  (async (url: string) => {
    const u = new URL(url);
    const r = table[u.pathname] ?? { s: 404 };
    return new Response("", { status: r.s, headers: r.loc ? { location: r.loc } : {} });
  }) as unknown as typeof fetch;

const sonder = (
  table: Record<string, Rep>,
  declarations: Parameters<typeof sondeRedirectionsDeclarees>[0]["declarations"],
  dejaConnus?: ReadonlyArray<string>,
) =>
  sondeRedirectionsDeclarees({
    fetcher: faux(table),
    hote: "exemple.test",
    declarations,
    pause: async () => {},
    ...(dejaConnus ? { dejaConnus } : {}),
  });

const galerie = {
  sondables: [
    {
      source: "/fr/galerie/double",
      destination: "/fr/galerie/juste",
      statut: 301 as const,
      origine: "galerie",
    },
  ],
  nonSondees: 0,
};

describe("R8 · cartes galerie, console et 410", () => {
  it("la carte de la galerie est déclarée, image retirée comprise", () => {
    const d = declarationsGalerie();
    expect(d.sondables.length).toBeGreaterThan(50);
    expect(d.sondables.some((x) => x.destination === "/fr/galerie")).toBe(true);
    expect(d.sondables.every((x) => x.source.startsWith("/fr/galerie/"))).toBe(true);
  });

  it("une redirection de galerie en deux sauts est un écart", async () => {
    const r = await sonder(
      {
        "/fr/galerie/double": { s: 301, loc: "/fr/galerie/juste" },
        "/fr/galerie/juste": { s: 301, loc: "/fr/galerie/autre" },
      },
      galerie,
    );
    expect(r).toMatchObject({ statut: "signale", parMotif: { chaine: 1 } });
  });

  it("un 410 attendu qui répond 200 est un écart ; qui répond 410, non", async () => {
    const d = declarationsDisparues();
    const source = d.sondables[0]!.source;
    expect(d.sondables[0]!.statut).toBe(410);
    const une = { sondables: [d.sondables[0]!], nonSondees: 0 };
    expect(await sonder({ [source]: { s: 200 } }, une)).toMatchObject({
      parMotif: { non_retiree: 1 },
    });
    expect(await sonder({ [source]: { s: 410 } }, une)).toMatchObject({ statut: "ok" });
  });

  it("console : un seul saut 308, sans suivre la page protégée, préfixe jamais relevé", async () => {
    const d = declarationsVisibilite("prefixe-essai");
    const table: Record<string, Rep> = {};
    for (const x of d.sondables)
      table[new URL(x.source, "https://exemple.test").pathname] = { s: 200 };
    const r = await sonder(table, d);
    expect(r).toMatchObject({ statut: "signale" });
    expect(JSON.stringify(r)).not.toContain("prefixe-essai");
    for (const x of d.sondables)
      table[new URL(x.source, "https://exemple.test").pathname] = { s: 308, loc: x.destination };
    expect(await sonder(table, d)).toMatchObject({ statut: "ok" });
    expect(declarationsVisibilite(undefined).sondables).toEqual([]);
  });

  it("même écart deux semaines : une seule alerte", async () => {
    const table = { "/fr/galerie/double": { s: 200 } };
    const s1 = await sonder(table, galerie);
    if (s1.statut === "indisponible") throw new Error("relevé attendu");
    const s2 = await sonder(table, galerie, s1.connus);
    const alerter = (r: unknown) =>
      alertesRedirections(
        { releveLe: "2026-12-22T09:00:00Z", redirectionsDeclarees: r },
        new Date("2026-12-23T09:00:00Z"),
      );
    expect(alerter(s1)).toHaveLength(1);
    expect(alerter(s2)).toHaveLength(0);
  });

  it("source non lue : reste connue, pas de nouvelle alerte au retour", async () => {
    const s1 = await sonder({ "/fr/galerie/double": { s: 200 } }, galerie);
    if (s1.statut === "indisponible") throw new Error("relevé attendu");
    const deux = {
      sondables: [...galerie.sondables, ...declarationsDisparues().sondables.slice(0, 1)],
      nonSondees: 0,
    };
    const s2 = await sonder(
      { "/fr/galerie/double": { s: 503 }, [deux.sondables[1]!.source]: { s: 410 } },
      deux,
      s1.connus,
    );
    if (s2.statut === "indisponible") throw new Error("relevé attendu");
    expect(s2.connus).toEqual(s1.connus);
  });
});

describe("R13 · six gabarits par semaine", () => {
  const plan = [
    "/fr/carrieres/poste",
    "/fr/formations/une",
    "/fr/blog/article",
    "/fr/guides/guide",
    "/fr/implantations/region/ville",
    "/fr/equipe/une-personne",
  ];
  it("la semaine 2 diffère de la semaine 1, et les semaines couvrent tous les gabarits", () => {
    const jour = (s: number) => new Date(Date.parse("2026-12-22T09:00:00Z") + s * 7 * 86_400_000);
    const s1 = gabaritsDeLaSemaine(jour(0), plan).map((x) => x.gabarit);
    const s2 = gabaritsDeLaSemaine(jour(1), plan).map((x) => x.gabarit);
    expect(s1).toHaveLength(6);
    expect(s2).toHaveLength(6);
    expect(s1.filter((g) => s2.includes(g))).toEqual([]);
    const tous = new Set(
      Array.from({ length: Math.ceil(TEMOINS.length / 6) }, (_, i) => i).flatMap((i) =>
        gabaritsDeLaSemaine(jour(i), plan).map((x) => x.gabarit),
      ),
    );
    expect(tous.size).toBe(TEMOINS.length);
  });
  it("gabarit sans adresse au plan : laissé de côté", () => {
    const tous = Array.from({ length: 6 }, (_, i) =>
      gabaritsDeLaSemaine(new Date(Date.parse("2026-12-22T09:00:00Z") + i * 7 * 86_400_000), []),
    ).flat();
    expect(tous.some((x) => x.gabarit === "article")).toBe(false);
  });
});

describe("P-sitemap-6 · hubs en noindex", () => {
  const base = "https://exemple.test";
  const calculer = (html: string | null) =>
    calculerHubsARemettre({
      base,
      routesVivantes: new Set(["/fr/hub", "/fr/hub/fiche"]),
      routesIndexables: new Set(["/fr/hub/fiche"]),
      cheminsDuPlan: new Set(["/fr/hub/fiche"]),
      lire: async () => html,
    });
  it("hub vide : rien, même si le menu pointe vers une fiche", async () => {
    const r = await calculer('<nav><a href="/fr/hub/fiche">m</a></nav><main><p>Bientôt</p></main>');
    expect(r.liste).toEqual({ total: 0, chemins: [] });
  });
  it("hub plein et hors plan : à remettre au plan", async () => {
    const r = await calculer(`<main><a href="${base}/fr/hub/fiche?x=1">Fiche</a></main>`);
    expect(r.liste).toEqual({ total: 1, chemins: ["/fr/hub"] });
  });
  it("hub illisible : non lu, jamais signalé", async () => {
    expect(await calculer(null)).toEqual({ liste: { total: 0, chemins: [] }, nonLus: 1 });
  });
});

describe("écrans : absent = « pas encore mesuré », jamais 0", () => {
  const prisma = (value: unknown) =>
    ({ contentGenConfig: { findUnique: async () => (value ? { value } : null) } }) as never;
  it("relevé bureau absent ou mal formé : null", async () => {
    expect(await lirePsiBureau(prisma(null))).toBeNull();
    expect(await lirePsiBureau(prisma({ leJour: "2026-12-21", mesures: [] }))).toBeNull();
  });
  it("relevé bureau : une ligne par page, métrique absente = null", async () => {
    const r = await lirePsiBureau(
      prisma({ leJour: "2026-12-21", mesures: [{ url: "/fr", metrique: "LCP", valeur: 1200 }] }),
    );
    expect(r).toEqual({
      leJour: "2026-12-21",
      pages: [{ url: "/fr", lcp: 1200, tbt: null, cls: null }],
    });
  });
  it("relevé des sondes absent : null", async () => {
    expect(await lireReleveSondes(prisma(null))).toBeNull();
  });
});
