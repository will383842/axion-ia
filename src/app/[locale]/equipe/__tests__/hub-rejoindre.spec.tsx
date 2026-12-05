/** [HUB-1a] Les deux liens de recrutement du hub gardent leur href et portent le nouveau libellé. */
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children, ...rest }: { href: string; children?: ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/marketing/FaqAccordion", () => ({ FaqAccordion: () => null }));
vi.mock("@/components/equipe/CarteCollaborateur", () => ({ CarteCollaborateur: () => null }));
vi.mock("@/components/equipe/CarteFrance", () => ({ CarteFrance: () => null }));
vi.mock("@/lib/equipe/collaborateurs", () => ({
  listPublishedMembers: async () => [],
  listMapPoints: async () => [],
}));
vi.mock("@/lib/equipe/hub", () => ({
  construireHubEquipe: () => ({
    sections: [{ categorie: { id: "apporteur", libellePluriel: "Collaborateurs" }, fiches: [] }],
    fichesCarte: [],
    indexables: [],
    williamsSurCarte: false,
  }),
}));

import Page from "../page";

describe("hub équipe — liens de recrutement", () => {
  it("deux liens vers /devenir-commercial-ia, libellé exact", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    const liens = [...html.matchAll(/<a[^>]*href="\/devenir-commercial-ia"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(liens).toHaveLength(2);
    for (const l of liens) expect(l[1]).toBe("Rejoindre le réseau Axion-IA.com");
  });
});
