// @vitest-environment node
// Lot L2 — page « Comment nous contrôlons les avis » : toujours en ligne, texte conforme.
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
// Aucune lecture de la base : la charte est statique (bouton éteint, 0 avis → toujours 200).
vi.mock("@/lib/prisma", () => ({
  prisma: new Proxy(
    {},
    {
      get: () => {
        throw new Error("la charte ne lit pas la base");
      },
    },
  ),
}));
vi.mock("next-intl/server", () => ({
  setRequestLocale: () => {},
  getTranslations: async () => (k: string) => k,
}));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ children }: { children?: ReactNode }) => <a href="#x">{children}</a>,
}));

// Version actuelle de la page (clé éteinte) : `choix` n'est pas chargé (il tire `@/auth`).
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLd", () => ({ JsonLd: () => null }));
vi.mock("@/components/layout/Section", () => ({
  Section: ({
    title,
    description,
    children,
  }: {
    title?: ReactNode;
    description?: ReactNode;
    children?: ReactNode;
  }) => (
    <section>
      {title ? <h1>{title}</h1> : null}
      {description ? <p>{description}</p> : null}
      {children}
    </section>
  ),
}));

import CharteAvisPage, { generateMetadata } from "@/app/[locale]/avis/charte/page";

describe("charte des avis", () => {
  it("se rend sans base", async () => {
    const el = await CharteAvisPage({ params: Promise.resolve({ locale: "fr" }) });
    const html = renderToStaticMarkup(el);
    for (const mot of [
      "Comment nous contrôlons les avis",
      "15 jours ouvrés",
      "positifs",
      "négatifs",
      "chronolog",
      "Expérience vérifiée",
      "collaborateurs",
    ]) {
      expect(html).toContain(mot);
    }
  });
  it("n'emploie aucun mot interdit", async () => {
    const html = renderToStaticMarkup(
      await CharteAvisPage({ params: Promise.resolve({ locale: "fr" }) }),
    );
    expect(html).not.toMatch(/Grenoble|Qualiopi|OPCO|apporteur d'affaires|apporteur d’affaires/i);
  });
  it("indexable", async () => {
    const m = await generateMetadata({ params: Promise.resolve({ locale: "fr" }) });
    expect(JSON.stringify(m)).not.toContain("noindex");
    expect(JSON.stringify(m.title)).toContain("avis");
  });
});
