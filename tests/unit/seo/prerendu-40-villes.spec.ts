/**
 * Pages par-ville (5 services) : AUCUNE n'est prérendue au build.
 *
 * Leur balise robots dépend de l'interrupteur VILLES_PORTE_QUALITE_ACTIVE, fourni à
 * l'exécution seulement. Prérendues, elles gravaient `noindex` dans leur HTML (190 pages
 * servies noindex alors que le plan du site les annonçait). `generateStaticParams`
 * renvoie donc [] : elles sont fabriquées à la demande, avec le vrai état de l'interrupteur.
 * Le seuil de 100 000 habitants ne sert plus qu'aux hubs /implantations.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

import { buildStaticParams } from "@/components/sections/VilleServicePageTemplate";

// Le gabarit importe des composants qui tirent next-intl / next ; seule
// `buildStaticParams` (pure) est exercée ici.
vi.mock("@/i18n/navigation", () => ({ Link: () => null }));
vi.mock("@/i18n/routing", () => ({ routing: { locales: ["fr", "en"] } }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (k: string) => k,
  setRequestLocale: () => {},
}));
vi.mock("next/navigation", () => ({ notFound: () => {}, redirect: () => {} }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

const SERVICES = ["audit", "formations", "implementation", "un-a-un", "sites-web-augmentes"];

describe("buildStaticParams — pages par-ville fabriquées à la demande", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("renvoie [] quel que soit l'environnement", () => {
    expect(buildStaticParams()).toEqual([]);
    vi.stubEnv("BUILD_SSG_VILLES_INDEXABLE_ONLY", "true");
    expect(buildStaticParams()).toEqual([]);
    vi.stubEnv("BUILD_SSG_VILLES_INDEXABLE_ONLY", "false");
    expect(buildStaticParams()).toEqual([]);
  });

  it.each(SERVICES)(
    "la route %s/par-ville garde ISR 24 h, dynamicParams et buildStaticParams",
    (svc) => {
      const src = readFileSync(
        path.join(process.cwd(), "src", "app", "[locale]", svc, "par-ville", "[ville]", "page.tsx"),
        "utf8",
      );
      expect(src).toMatch(/export const generateStaticParams = buildStaticParams;/);
      expect(src).toMatch(/export const revalidate = 86400;/);
      expect(src).toMatch(/export const dynamicParams = true;/);
      expect(src).not.toMatch(/force-dynamic/);
    },
  );
});
