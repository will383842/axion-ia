/**
 * V3b : briques de mise en place (clé « mise-en-place-brique », 9 pages). Éteinte / allumée : mêmes titre et description,
 * aucun lien interne d'origine perdu (boutons avec objet, glossaire), un seul FAQPage visible.
 */
import type { ReactNode } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  allumer,
  doublons,
  feuillesDe,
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
  "agents",
  "chatbot",
  "crm-erp",
  "documents",
  "ia-custom",
  "integrations",
  "no-code",
  "processus",
  "structuration",
] as const;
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

  it("aucun lien interne d'origine perdu", () => {
    expect(manquants(liensDe(ancien.html), liensDe(nouveau.html))).toEqual([]);
  });

  it("le bouton « Décrire mon besoin » garde son objet", () => {
    expect(liensDe(nouveau.html)).toContain(`/fr/contact?type=implementation&subType=${nom}`);
  });

  it("la feuille « maillage » est écrite une seule fois (boutons d'action + maillage), aucune feuille en double", () => {
    expect(nouveau.html).toContain('data-maillage="actions"');
    expect(nouveau.html).toContain('data-maillage="2027"');
    expect(nombre(feuillesDe(nouveau.html), "/refonte/pages/maillage.css")).toBe(1);
    expect(doublons(feuillesDe(nouveau.html))).toEqual([]);
  });

  it("glossaire : « Voir tout le glossaire »", () => {
    expect(texteVisible(nouveau.html)).toContain("Voir tout le glossaire");
  });

  it("FAQ visible = FAQPage (un seul) ; Service présent", () => {
    const t = typesJsonLd(nouveau.html);
    expect(nombre(t, "FAQPage")).toBe(1);
    expect(nombre(t, "Service")).toBeGreaterThanOrEqual(1);
    expect((nouveau.html.match(/<main[\s>]/g) ?? []).length).toBe(0);
  });
});
