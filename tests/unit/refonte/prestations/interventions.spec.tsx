/**
 * V3b : pages interventions (clé « interventions »). Éteinte / allumée : mêmes titre et description,
 * aucun lien interne d'origine perdu (boutons avec objet, glossaire), un seul FAQPage visible.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { JOURNEE_IA_TIER, formatTierPrice } from "@/content/pricing";
import {
  allumer,
  liensDe,
  manquants,
  nombre,
  rendu,
  texteVisible,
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

const SLUGS = [
  "coaching-decouverte",
  "dirigeant-vision-strategique",
  "dirigeants",
  "individuel",
] as const;
const params = { params: Promise.resolve({ locale: "fr" }) };

async function lirePage(nom: string, allumee: boolean) {
  allumer(allumee);
  const mod = (await import(`../../../../src/app/[locale]/interventions/${nom}/page.tsx`)) as {
    default: (p: typeof params) => Promise<ReactNode>;
    generateMetadata: (p: typeof params) => Promise<Record<string, unknown>>;
  };
  const html = rendu(await mod.default(params));
  const meta = titreEtDescription(await mod.generateMetadata(params));
  return { html, meta };
}

describe.each(SLUGS)("interventions/%s : éteinte / allumée", (nom) => {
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

  it("aucun lien interne d'origine perdu", () => {
    expect(manquants(liensDe(ancien.html), liensDe(nouveau.html))).toEqual([]);
  });

  it("FAQ visible = FAQPage (un seul) ; Service présent", () => {
    const t = typesJsonLd(nouveau.html);
    const visible = (nouveau.html.match(/<summary[^>]*data-faq-q/g) ?? []).length;
    expect(nombre(t, "FAQPage")).toBeLessThanOrEqual(1);
    expect(nombre(t, "FAQPage") === 1).toBe(visible > 0);
    expect((nouveau.html.match(/<main[\s>]/g) ?? []).length).toBe(0);
  });

  it("prix : le seul montant visible est celui de pricing.ts (Journée IA)", () => {
    const prix = formatTierPrice(JOURNEE_IA_TIER, "fr");
    const montants = texteVisible(nouveau.html).match(/\d[\d\s\u00a0\u202f.,]*\s?k?€/g) ?? [];
    const attendu = prix.replace(/\s+HT$/, "").replace(/[\s\u00a0\u202f]/g, "");
    for (const m of montants) expect(m.replace(/[\s\u00a0\u202f]/g, "")).toBe(attendu);
  });
});
