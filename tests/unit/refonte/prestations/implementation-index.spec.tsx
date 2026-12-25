/**
 * V3b : briques de mise en place (clé « mise-en-place-index », 9 pages). Éteinte / allumée : mêmes titre et description,
 * aucun lien interne d'origine perdu (boutons avec objet, glossaire), un seul FAQPage visible.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  allumer,
  liensDe,
  manquants,
  nombre,
  rendu,
  titreEtDescription,
  typesJsonLd,
} from "../outils/eteint-allume";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => globalThis.__REFONTE_ALLUMEE === true,
  avecApercu: (_c: string, m: unknown) => m,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({ UnifiedContactForm: () => null }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/components/motion/FadeInOnView", () => ({
  FadeInOnView: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/services/RelatedKnowledge", () => ({ RelatedKnowledge: () => null }));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getTranslations: async () => (k: string) => k,
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));

const SLUGS = ["par-fonction", "par-techno"] as const;
const params = { params: Promise.resolve({ locale: "fr" }) };

async function lirePage(nom: string, allumee: boolean) {
  allumer(allumee);
  const mod = (await import(`../../../../src/app/[locale]/implementation/${nom}/page.tsx`)) as {
    default: (p: typeof params) => Promise<ReactNode>;
    generateMetadata: (p: typeof params) => Promise<Record<string, unknown>>;
  };
  const html = rendu(await mod.default(params));
  const meta = titreEtDescription(await mod.generateMetadata(params));
  return { html, meta };
}

describe.each(SLUGS)("implementation/%s : éteinte / allumée", (nom) => {
  let ancien: Awaited<ReturnType<typeof lirePage>>;
  let nouveau: Awaited<ReturnType<typeof lirePage>>;
  beforeAll(async () => {
    ancien = await lirePage(nom, false);
    nouveau = await lirePage(nom, true);
  });

  it("titre et description : exactement ceux de la page ancienne", () => {
    expect(nouveau.meta.titre).toBe(ancien.meta.titre);
    expect(nouveau.meta.description).toBe(ancien.meta.description);
  });

  it("JSON-LD : aucun type d'origine perdu", () => {
    const n = new Set(typesJsonLd(nouveau.html));
    expect([...new Set(typesJsonLd(ancien.html))].filter((t) => !n.has(t))).toEqual([]);
  });

  it("aucun lien interne d'origine perdu", () => {
    expect(manquants(liensDe(ancien.html), liensDe(nouveau.html))).toEqual([]);
  });

  it("FAQ visible = FAQPage : par-fonction 5 questions, par-techno 4, jamais l'un sans l'autre", () => {
    const t = typesJsonLd(nouveau.html);
    const visible = (nouveau.html.match(/<summary[^>]*data-faq-q/g) ?? []).length;
    expect(nombre(t, "FAQPage")).toBe(visible > 0 ? 1 : 0);
    expect(visible).toBe(nom === "par-techno" ? 4 : 5);
    expect(nombre(t, "ItemList")).toBeGreaterThanOrEqual(1);
    expect((nouveau.html.match(/<main[\s>]/g) ?? []).length).toBe(0);
  });
});
