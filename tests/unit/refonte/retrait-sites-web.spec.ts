/**
 * Retrait de l'offre « sites web avec IA » (décision du dirigeant du 22/12/2026).
 *
 * 1. Aucune ancienne adresse ne répond 404 : redirection permanente (308) vers la mise en place de la même
 *    langue, pour la page mère, chaque sous-page et chaque page par ville.
 * 2. Aucun lien interne du menu, du pied ni du plan du site ne pointe vers l'offre.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({
  prisma: {
    article: { findMany: vi.fn(async () => []), findFirst: vi.fn(async () => null) },
    category: { findMany: vi.fn(async () => []) },
    knowledgeEntry: { findMany: vi.fn(async () => []), count: vi.fn(async () => 0) },
  },
}));
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string) => k,
  setRequestLocale: () => {},
  getLocale: async () => "fr",
}));

import sitemap, { generateSitemaps } from "@/app/sitemap";
import { PRESTATIONS_NAV } from "@/components/nav/prestations-nav";
import {
  GROUPES_PIED,
  LEGAL,
  PRESTATIONS,
  RESSOURCES_MENU,
  tousLesLiens,
} from "@/components/nav/v2027/nav-registre";
import { SERVICES, SERVICE_BY_ID } from "@/content/services";
import { routing } from "@/i18n/routing";
import { mapEnToFr } from "@/lib/i18n/en-to-fr-redirect";
import { resolveLegacyRedirect } from "@/lib/legacy-redirects";
import {
  CIBLE_SITES_WEB_RETIRE,
  SEGMENT_SITES_WEB_RETIRE,
  redirectionSitesWebRetire,
} from "@/lib/refonte/sites-web-retires";

const RACINE = process.cwd();
const lire = (...p: string[]) => readFileSync(path.join(RACINE, ...p), "utf8");

/** Les sous-pages qui existaient le jour du retrait (dossiers de `src/app/[locale]/sites-web-augmentes/`). */
const SOUS_PAGES = [
  "chatbot-rag",
  "creer-saas-ia",
  "magento",
  "personnalisation",
  "plateforme-native",
  "prestashop",
  "recherche-semantique",
  "recommandation",
  "sans-refonte",
  "shopify",
  "ux-ui-product-design",
  "woocommerce",
  "wordpress",
] as const;

const viseLOffre = (href: string): boolean => href.includes(SEGMENT_SITES_WEB_RETIRE);

describe("redirectionSitesWebRetire : jamais de 404 pour l'ancienne offre", () => {
  it("la page mère va à la mise en place de la même langue", () => {
    expect(redirectionSitesWebRetire("/fr/sites-web-augmentes")).toBe("/fr/implementation");
    expect(redirectionSitesWebRetire("/fr/sites-web-augmentes/")).toBe("/fr/implementation");
    expect(redirectionSitesWebRetire("/en/sites-web-augmentes")).toBe("/en/implementation");
  });

  it("chaque sous-page, dans chaque langue", () => {
    for (const langue of routing.locales) {
      for (const slug of SOUS_PAGES) {
        expect(redirectionSitesWebRetire(`/${langue}/sites-web-augmentes/${slug}`), slug).toBe(
          `/${langue}${CIBLE_SITES_WEB_RETIRE}`,
        );
      }
    }
  });

  it("les pages par ville et une adresse sans langue (un seul saut, vers le français)", () => {
    expect(redirectionSitesWebRetire("/fr/sites-web-augmentes/par-ville/lyon")).toBe(
      "/fr/implementation",
    );
    expect(redirectionSitesWebRetire("/en/sites-web-augmentes/par-ville/paris")).toBe(
      "/en/implementation",
    );
    expect(redirectionSitesWebRetire("/sites-web-augmentes")).toBe("/fr/implementation");
    expect(redirectionSitesWebRetire("/sites-web-augmentes/wordpress")).toBe("/fr/implementation");
  });

  it("ne touche aucune autre route", () => {
    for (const chemin of [
      "/fr",
      "/fr/implementation",
      "/fr/implementation/par-ville/lyon",
      "/fr/sites-web-augmentes-bis",
      "/fr/blog/sites-web-augmentes",
      "/fr/blog/categorie/blog-sites-web-augmentes",
      "/fr/faq/par-thematique/sites-web",
    ]) {
      expect(redirectionSitesWebRetire(chemin), chemin).toBeNull();
    }
  });

  it("langue anglaise désactivée : la cible anglaise mène à la mise en place en français", () => {
    expect(mapEnToFr("/en/implementation")).toBe("/fr/implementation");
  });

  it("la cible existe et les dossiers de l'offre n'existent plus", () => {
    expect(existsSync(path.join(RACINE, "src/app/[locale]/implementation/page.tsx"))).toBe(true);
    expect(existsSync(path.join(RACINE, "src/app/[locale]/sites-web-augmentes"))).toBe(false);
    expect(existsSync(path.join(RACINE, "src/components/services/sites-web"))).toBe(false);
  });

  it("proxy.ts rend un 308, avant la règle de la langue anglaise", () => {
    const proxy = lire("src", "proxy.ts");
    const i = proxy.indexOf("redirectionSitesWebRetire(req.nextUrl.pathname)");
    expect(i).toBeGreaterThan(0);
    expect(i).toBeLessThan(proxy.indexOf("// 0. EN locale disabled"));
    expect(proxy.slice(i, i + 400)).toMatch(/NextResponse\.redirect\([^;]+, 308\)/);
  });

  it("les anciennes redirections ne passent plus par l'offre (un seul saut)", () => {
    expect(resolveLegacyRedirect("/codage-developpement")).toBe("/implementation");
    expect(resolveLegacyRedirect("/implantations/occitanie/toulouse/sites-web-ia")).toBe(
      "/implementation",
    );
    expect(lire("next.config.ts")).not.toMatch(/destination:\s*"[^"]*sites-web-augmentes/);
  });
});

describe("aucun lien interne du menu, du pied ni du plan du site ne pointe vers l'offre", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("menu et pied (navigation 2027)", () => {
    const liens = [
      ...tousLesLiens(),
      ...PRESTATIONS,
      ...RESSOURCES_MENU,
      ...LEGAL,
      ...GROUPES_PIED.flatMap((g) => g.liens),
    ];
    expect(liens.length).toBeGreaterThan(20);
    for (const l of liens) expect(viseLOffre(l.href), `${l.id} → ${l.href}`).toBe(false);
    expect(PRESTATIONS.map((p) => p.href)).toEqual([
      "/audit",
      "/formations",
      "/implementation",
      "/un-a-un",
    ]);
  });

  it("menu et pied (ancienne navigation) et liste des services", () => {
    for (const p of PRESTATIONS_NAV) expect(viseLOffre(p.href), p.id).toBe(false);
    expect(PRESTATIONS_NAV.map((p) => p.id)).not.toContain("sitesWeb");
    expect(SERVICES.map((s) => s.id)).toEqual(["formations", "unAUn", "audit", "implementation"]);
    // L'identifiant reste lisible pour les clés persistées, mais ne mène plus à l'offre.
    expect(SERVICE_BY_ID.sitesWeb.href).toBe(CIBLE_SITES_WEB_RETIRE);
  });

  it("aucune route déclarée pour l'offre", () => {
    expect(Object.keys(routing.pathnames).filter(viseLOffre)).toEqual([]);
  });

  it("plan du site : aucun sous-plan ni aucune adresse de l'offre, porte des villes allumée ou éteinte", async () => {
    for (const drapeau of ["true", ""]) {
      vi.stubEnv("VILLES_PORTE_QUALITE_ACTIVE", drapeau);
      const ids = (await generateSitemaps()).map((s) => String(s.id));
      expect(ids.length).toBeGreaterThan(3);
      expect(ids.filter((id) => id.includes("sites-web"))).toEqual([]);
      for (const id of ["pages", ...ids.filter((i) => i.startsWith("services-villes-"))]) {
        const entrees = await sitemap({ id: Promise.resolve(id) });
        const fautives = entrees
          .flatMap((e) => [e.url, ...Object.values(e.alternates?.languages ?? {})])
          .filter((u): u is string => typeof u === "string" && viseLOffre(u));
        expect(fautives, id).toEqual([]);
      }
    }
    // L'ancien sous-plan, appelé directement, ne rend plus rien.
    const ancien = await sitemap({ id: Promise.resolve("services-villes-sites-web-augmentes") });
    expect(ancien).toEqual([]);
  });

  it("plan du site lisible et fichiers pour les robots (llms) : plus d'entrée pour l'offre", () => {
    expect(
      lire("src", "app", "[locale]", "plan-du-site", "_v2027", "contenu-2027.ts"),
    ).not.toContain(SEGMENT_SITES_WEB_RETIRE);
    expect(lire("src", "app", "_llms", "reference.ts")).not.toContain(SEGMENT_SITES_WEB_RETIRE);
    expect(lire("src", "app", "_llms", "faits-communs.ts")).not.toMatch(/sitesWeb|SITES_WEB/);
  });
});
