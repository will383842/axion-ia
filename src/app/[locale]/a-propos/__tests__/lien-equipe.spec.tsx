/** `/a-propos` — un lien vers le hub de l'équipe, qui nomme le fondateur. */
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({
  setRequestLocale: () => undefined,
  getLocale: async () => "fr",
  getTranslations: async () => (k: string) => k,
}));
vi.mock("@/i18n/navigation", () => ({
  useRouter: () => ({ push: () => undefined }),
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

// Aperçu de la refonte 2027 : éteint ici (l'ancien corps est testé), et `@/auth` n'est pas chargé.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));

// Entité complète : lue en base (et par `@/auth`), vérifiée par `organisation-forme-reference.spec.ts`.
vi.mock("@/components/seo/EntiteComplete", () => ({ EntiteComplete: () => null }));

import Page from "../page";

describe("a-propos — lien vers l'équipe", () => {
  it("un lien vers /equipe dont le texte contient « fondée par Williams Jullin »", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    const lien = html.match(/<a[^>]*href="\/equipe"[^>]*>([\s\S]*?)<\/a>/);
    expect(lien, "lien vers l'équipe absent").not.toBeNull();
    expect(lien?.[1] ?? "").toContain("fondée par Williams Jullin");
  });
});
