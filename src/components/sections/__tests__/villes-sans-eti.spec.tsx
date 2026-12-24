/**
 * Règle de Will (27/05) : les pages de villes parlent d'abord aux TPE et PME, le mot « ETI » n'y paraît plus.
 * Deux contrôles : (1) les champs français que rendent les pages prestation × ville, pour TOUTES les villes ;
 * (2) le texte réellement rendu (page en ligne et version 2027) des villes indexables et des villes corrigées.
 * Hors contrôle : les champs jamais rendus (`pitchFr`, `servicesContext`, `faqGeolocalisee`, champs anglais).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const apercu = vi.hoisted(() => ({ nouvelle: false }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => apercu.nouvelle,
  avecApercu: (_id: string, m: object) => m,
}));
vi.mock("next-intl/server", async (original) => ({
  ...(await original<object>()),
  setRequestLocale: () => undefined,
}));
vi.mock("@/server/content-gen/blog/get-articles-by-ville", () => ({
  getBlogArticlesByVille: async () => [],
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: React.ReactNode }) => (
    <a href={String(href)}>{children}</a>
  ),
}));

import { renderVilleServicePage } from "@/components/sections/VilleServicePageTemplate";

import { VILLES, isVilleIndexable, type Ville } from "@/content/villes";
import type { VilleServiceCopyLocale } from "@/content/villes/copy/types";
import { ficheLocale } from "@/content/villes/fiches-locales";
import { filtrerTarifsParTailleAffichee } from "@/content/villes/filtre-tailles-affichees";
import { estCitableDansLeMaillage } from "@/content/villes/villes-indexees";

/** « ETI » en mot entier : « ETIS » (laboratoire de Cergy) est un nom propre, il reste. */
const ETI = /(?<![\p{L}\p{N}])ETI(?![\p{L}\p{N}])/u;

const FAMILLES = [
  ["audit", "audit"],
  ["interventions", "interventions"],
  ["implementation", "implementation"],
  ["un-a-un", "unAUn"],
  ["sites-web-augmentes", "sitesWeb"],
] as const;

/** Villes dont un texte affiché citait « ETI » avant ce lot. */
const VILLES_CORRIGEES = [
  "alencon",
  "auxerre",
  "bayonne",
  "biarritz",
  "boulogne-sur-mer",
  "carquefou",
  "dijon",
  "fresnes",
  "gap",
  "lens",
  "reims",
  "rennes",
  "saint-cloud",
  "saint-etienne",
  "saint-germain-en-laye",
  "salon-de-provence",
  "strasbourg",
  "toulon",
  "tours",
  "wattrelos",
];

function textesDuService(c: VilleServiceCopyLocale): string[] {
  return [
    c.hero,
    ...c.whyHere,
    ...c.methodology.flatMap((m) => [m.step, m.detail]),
    ...filtrerTarifsParTailleAffichee(c.pricing).flatMap((p) => [p.sizeLabel, p.price, p.detail]),
    ...c.faq.flatMap((f) => [f.q, f.a]),
    c.guarantees,
  ];
}

function textesAffiches({ slug, copy, economicData }: Ville): string[] {
  if (!copy) return [];
  return [
    // Page d'implantation : secteurs et fiche locale.
    ...(economicData?.topSectorsNaf ?? []).map((s) => s.label),
    JSON.stringify(ficheLocale(slug) ?? ""),
    copy.directAnswerFr,
    copy.ecosystemFr,
    ...(copy.topSectorsNaf ?? []),
    ...FAMILLES.flatMap(([, cle]) => {
      const bloc = copy.services?.[cle];
      return bloc ? textesDuService(bloc.fr) : [];
    }),
  ].filter((t): t is string => Boolean(t));
}

const aRendre = VILLES.filter(
  (v) => VILLES_CORRIGEES.includes(v.slug) || (v.copy?.services?.audit && isVilleIndexable(v.slug)),
);

async function rendusFautifs(nouvelle: boolean): Promise<{ pages: number; fautifs: string[] }> {
  apercu.nouvelle = nouvelle;
  let pages = 0;
  const fautifs: string[] = [];
  // La version 2027 ne sert que les villes citables ; les autres gardent la page en ligne.
  const villes = nouvelle ? aRendre.filter((v) => estCitableDansLeMaillage(v.slug)) : aRendre;
  for (const ville of villes) {
    for (const [service, cle] of FAMILLES) {
      if (!ville.copy?.services?.[cle]) continue;
      const html = renderToStaticMarkup(
        await renderVilleServicePage({ service, locale: "fr", villeSlug: ville.slug }),
      );
      expect(html).toContain(nouvelle ? 'data-refonte="2027"' : "<h1");
      pages += 1;
      // Balises comprises : le JSON-LD et les attributs `alt` sont lus par les moteurs.
      const i = html.search(ETI);
      if (i >= 0)
        fautifs.push(`${service}/${ville.slug} : ${html.slice(Math.max(0, i - 60), i + 60)}`);
    }
  }
  return { pages, fautifs };
}

describe("villes : le mot « ETI » n'est plus affiché", () => {
  it("aucun champ affiché, dans aucune ville", () => {
    expect(VILLES.filter((v) => v.copy?.services).length).toBeGreaterThan(300);
    const fautifs = VILLES.flatMap((v) =>
      textesAffiches(v)
        .filter((t) => ETI.test(t))
        .map((t) => `${v.slug} : ${t.slice(0, 160)}`),
    );
    expect(fautifs).toEqual([]);
  });

  it("aucune page rendue (version en ligne), JSON-LD compris", async () => {
    const { pages, fautifs } = await rendusFautifs(false);
    expect(pages).toBeGreaterThan(100);
    expect(fautifs).toEqual([]);
  }, 60_000);

  it("aucune page rendue (version 2027)", async () => {
    const { pages, fautifs } = await rendusFautifs(true);
    expect(pages).toBeGreaterThan(100);
    expect(fautifs).toEqual([]);
  }, 60_000);

  it("Dijon : URGO, entreprise de santé, n'est pas dite « agroalimentaire »", () => {
    const dijon = VILLES.find((v) => v.slug === "dijon");
    expect(dijon?.copy?.ecosystemFr).toContain("sièges industriels (URGO Chenôve, Amora)");
  });

  it("Wattrelos : le tissu local ne se réduit pas aux entreprises des zones citées", () => {
    const wattrelos = VILLES.find((v) => v.slug === "wattrelos");
    expect(JSON.stringify(wattrelos?.copy?.services?.sitesWeb?.fr)).toContain(
      "réunit des entreprises industrielles des zones de l'Avelin",
    );
  });

  it("le motif vise le mot entier", () => {
    expect(ETI.test("PME/ETI industrielles")).toBe(true);
    expect(ETI.test("un territoire d'ETI : près")).toBe(true);
    expect(ETI.test("laboratoire ETIS UMR CNRS 8051")).toBe(false);
  });
});
