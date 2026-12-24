/** `/a-propos` — un lien vers le hub des apporteurs d'affaires, avec son ancre. */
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
// Composant serveur ASYNCHRONE (lit la base) : `renderToStaticMarkup` ne sait pas le suspendre, et il est
// hors sujet ici (couvert par tests/unit/epingles/infographies-rendu.spec.tsx).
vi.mock("@/components/epingles/InfographiesDeLaPage", () => ({ InfographiesDeLaPage: () => null }));

// Bloc d'avis : composant serveur asynchrone (lit la base), hors sujet ici (voir tests/unit/reviews/bloc-avis.spec.tsx).
vi.mock("@/components/reviews/BlocAvis", () => ({ BlocAvis: () => null }));

// Aperçu de la refonte 2027 : éteint ici (l'ancien corps est testé), et `@/auth` n'est pas chargé.
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_id: string, meta: unknown) => meta,
}));

// Entité complète : lue en base (et par `@/auth`), vérifiée par `organisation-forme-reference.spec.ts`.
vi.mock("@/components/seo/EntiteComplete", () => ({ EntiteComplete: () => null }));

import Page from "../page";

describe("a-propos — lien vers les apporteurs", () => {
  it("le rendu contient le href du hub et l'ancre « Rejoindre l'équipe d'Axion-IA.com »", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    const lien = html.match(/<a[^>]*href="\/devenir-commercial-ia"[^>]*>([\s\S]*?)<\/a>/);
    expect(lien, "lien vers le hub absent").not.toBeNull();
    expect((lien?.[1] ?? "").replace(/&#x27;|&#39;/g, "'")).toBe(
      "Rejoindre l'équipe d'Axion-IA.com",
    );
  });

  it("le rendu FR lie le hub /equipe et porte l'alt du portrait du fondateur", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    expect(html).toMatch(/<a[^>]*href="\/equipe"/);
    expect(html.replace(/&#x27;|&#39;/g, "'")).toContain(
      'alt="Portrait de Williams Jullin, fondateur d\'Axion-IA.com"',
    );
  });
});
