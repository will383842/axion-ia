/**
 * V3b : Audit IA (cible, stratégique PME, stratégique ETI). Clé « audit-niveau » éteinte et allumée : mêmes titre et
 * description, aucun lien interne d'origine perdu, un seul FAQPage visible, ~50 liens par ville dans un `<details>` fermé.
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
vi.mock("@/lib/equipe/carte-source", () => ({
  lireCarteCollaborateurs: async () => ({ fiches: [] }),
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "/"}>{children}</a>
  ),
}));
vi.mock("@/components/forms/UnifiedContactForm", () => ({ UnifiedContactForm: () => null }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));
vi.mock("@/components/services/RelatedKnowledge", () => ({ RelatedKnowledge: () => null }));
vi.mock("@/components/services/audit/ClientLogosMarqueeBand", () => ({
  ClientLogosMarqueeBand: () => null,
}));
vi.mock("@/components/sections/ContactBand", () => ({ ContactBand: () => null }));
vi.mock("@/components/motion/FadeInOnView", () => ({
  FadeInOnView: ({ children }: { children?: ReactNode }) => <>{children}</>,
}));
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

const PAGES = ["cible", "strategique-pme", "strategique-eti"] as const;
const params = { params: Promise.resolve({ locale: "fr" }) };

async function lirePage(nom: (typeof PAGES)[number], allumee: boolean) {
  allumer(allumee);
  const mod = (await import(`../../../../src/app/[locale]/audit/${nom}/page.tsx`)) as {
    default: (p: typeof params) => Promise<ReactNode>;
    generateMetadata: (p: typeof params) => Promise<Record<string, unknown>>;
  };
  const html = rendu(await mod.default(params));
  const meta = titreEtDescription(await mod.generateMetadata(params));
  return { html, meta };
}

describe.each(PAGES)("audit/%s : éteinte / allumée", (nom) => {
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

  it("les liens par ville sont dans un <details> fermé, dans le HTML du serveur", () => {
    const m = nouveau.html.match(
      /<details(?![^>]*\sopen)[^>]*data-maillage="par-ville"[\s\S]*?<\/details>/,
    );
    expect(m, "details par-ville").not.toBeNull();
    expect((m![0].match(/\/audit\/par-ville\//g) ?? []).length).toBeGreaterThanOrEqual(40);
  });

  it("la feuille « maillage » est écrite une seule fois (boutons par format + maillage)", () => {
    expect(nouveau.html).toContain('data-maillage="actions"');
    expect(nouveau.html).toContain('data-maillage="2027"');
    expect(nombre(feuillesDe(nouveau.html), "/refonte/pages/maillage.css")).toBe(1);
    expect(doublons(feuillesDe(nouveau.html))).toEqual([]);
  });

  it("glossaire : liens de termes et « Voir tout le glossaire »", () => {
    expect(nouveau.html).toMatch(/\/fr\/glossaire"/);
    expect(texteVisible(nouveau.html)).toContain("Voir tout le glossaire");
  });

  it("un seul FAQPage, et seulement si la FAQ est visible ; un seul Service", () => {
    const t = typesJsonLd(nouveau.html);
    expect(nombre(t, "FAQPage")).toBeLessThanOrEqual(1);
    expect(nombre(t, "Service")).toBe(1);
    expect(nombre(t, "FAQPage") === 1).toBe(/data-faq|p27-faq|<summary/.test(nouveau.html));
    expect((nouveau.html.match(/<main[\s>]/g) ?? []).length).toBe(0);
  });
});
