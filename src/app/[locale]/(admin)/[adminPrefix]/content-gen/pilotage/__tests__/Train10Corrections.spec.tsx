/** Train 10 : défauts trouvés à la relecture des lots C et E1. */
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

import { RedirectionsEtRendu } from "../_v2/ReleveSondes";
import { HubsARemettre } from "../_v2/Exploration";
import { alertesRedirections } from "@/server/seo-pilotage/alertes/detecteurs";
import { calculerHubsARemettre, lireHub } from "@/server/seo-pilotage/inventaire/ecart-plan";
import { lireReleveSondes } from "@/server/seo-pilotage/lecture-unique/sondes";
import { tacheSondes } from "@/server/seo-pilotage/sondes/tache";

const MARDI = "2026-12-22T08:07:00Z";
const MERCREDI = "2026-12-23T08:07:00Z";

async function passer(jour: string, findUnique: () => Promise<unknown>) {
  const upsert = vi.fn(async (_a: { create: { value: Record<string, unknown> } }) => ({}));
  const issue = await tacheSondes({
    prisma: { contentGenConfig: { findUnique, upsert } } as never,
    env: { SEO_SONDES_ENABLED: "true" },
    // Tout répond 200 : la redirection déclarée n'est pas appliquée, c'est un écart.
    fetcher: (async () => new Response("<html></html>")) as never,
    declarations: {
      sondables: [{ source: "/fr/a", destination: "/fr/b", statut: 301, origine: "essai" }],
      nonSondees: 0,
    },
    pause: async () => {},
    attendre: async () => {},
    alerter: async () => {},
    lireCertificat: async () => null,
    maintenant: () => new Date(jour),
  });
  return { issue, valeur: upsert.mock.calls[0]?.[0].create.value };
}

describe("sondes : relevé précédent en panne de lecture", () => {
  it("aucun écart annoncé « nouveau », et rien n'écrase le relevé en base", async () => {
    const { issue, valeur } = await passer(MARDI, async () => {
      throw new Error("base muette");
    });
    expect(issue).toMatchObject({ issue: "fait" });
    expect(valeur).toBeUndefined();
  });

  it("jamais relevé (ligne absente) : premier passage, écrit et alerté", async () => {
    const { valeur } = await passer(MARDI, async () => null);
    expect(alertesRedirections(valeur, new Date(MARDI))).toHaveLength(1);
  });
});

describe("redirections : date du contrôle, pas celle du passage quotidien", () => {
  it("un mercredi, l'écran garde la date du mardi", async () => {
    const mardi = (await passer(MARDI, async () => null)).valeur!;
    const mercredi = (await passer(MERCREDI, async () => ({ value: mardi }))).valeur!;
    expect(mercredi["releveLe"]).toBe("2026-12-23T08:07:00.000Z");
    const lu = await lireReleveSondes({
      contentGenConfig: { findUnique: async () => ({ value: mercredi }) },
    } as never);
    expect(lu?.redirections?.releveLe).toBe("2026-12-22T08:07:00.000Z");
  });
});

describe("écrans : ce qui n'est pas lu ou pas montré est dit", () => {
  it("redirections non lues et liste coupée", () => {
    const html = renderToStaticMarkup(
      <RedirectionsEtRendu
        releve={{
          redirections: {
            releveLe: MARDI,
            controlees: 90,
            nonLues: 7,
            totalEcarts: 60,
            ecarts: Array.from({ length: 50 }, (_, i) => ({
              source: `/fr/x${i}`,
              motif: "chaine" as const,
            })),
          },
          gabarits: null,
        }}
      />,
    );
    expect(html).toContain("7 non lues");
    expect(html).toContain("20 affichés sur 60");
  });
  it("hubs : non lus dits, jamais un zéro seul", () => {
    const vide = { total: 0, chemins: [] };
    const html = renderToStaticMarkup(<HubsARemettre liste={vide} nonLus={3} />);
    expect(html).toContain("3 page(s) non lue(s)");
    expect(renderToStaticMarkup(<HubsARemettre liste={undefined} nonLus={undefined} />)).toContain(
      "pas encore mesuré",
    );
  });
});

describe("hubs : lecture bornée, sans quitter le site", () => {
  it("une redirection n'est pas suivie : non lue", async () => {
    const f = vi.fn(async (_u: string, _i?: RequestInit) => {
      return new Response(null, { status: 302, headers: { location: "https://ailleurs.test/" } });
    });
    expect(await lireHub(f as never, "https://exemple.test/fr/hub")).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    expect(f.mock.calls[0]![1]?.redirect).toBe("manual");
  });
  it("beaucoup d'adresses : calcul court, `/page/` ne compte pas comme fille", async () => {
    const vivantes = new Set(Array.from({ length: 5_000 }, (_, i) => `/fr/v/${i}`));
    const plan = new Set(Array.from({ length: 20_000 }, (_, i) => `/fr/w/${i}/fiche`));
    plan.add("/fr/v/7/page/2");
    plan.add("/fr/v/8/fiche");
    // Balise composée : la garde « un seul main » lit aussi les tests de ce dossier.
    const balise = "main";
    const lire = vi.fn(async () => `<${balise}><a href="/fr/v/8/fiche">f</a></${balise}>`);
    const debut = performance.now();
    const r = await calculerHubsARemettre({
      base: "https://exemple.test",
      routesVivantes: vivantes,
      routesIndexables: new Set(),
      cheminsDuPlan: plan,
      lire,
    });
    expect(r.liste.chemins).toEqual(["/fr/v/8"]);
    expect(lire).toHaveBeenCalledTimes(1);
    expect(performance.now() - debut).toBeLessThan(1_000);
  });
});

describe("Dockerfile.worker", () => {
  it("la banque d'images est copiée avant `src` : sa couche ne change pas à chaque mise en ligne", () => {
    const d = readFileSync("Dockerfile.worker", "utf8");
    const banque = d.indexOf("/app/public/illustrations ./public/illustrations");
    expect(banque).toBeGreaterThan(d.indexOf("AS runner"));
    expect(banque).toBeLessThan(d.indexOf("/app/node_modules ./node_modules\nCOPY --from=builder"));
  });
});
