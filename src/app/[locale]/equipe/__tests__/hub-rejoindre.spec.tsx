/** [HUB-1a] Les deux liens de recrutement du hub gardent leur href et portent le nouveau libellé. */
import { describe, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";

vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));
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
vi.mock("@/lib/equipe/hub", async () => {
  const { fichePublique } = await import("@/lib/equipe/regles");
  const fiche = fichePublique({
    slug: "camille-lyon",
    categorie: "apporteur",
    prenom: "Camille",
    estDirigeantPrincipal: false,
    accord: "f",
    fonction: "",
    reponseQui: "",
    afficherSurCarte: false,
    ville: "Lyon",
    departement: "69",
  });
  return {
    construireHubEquipe: () => ({
      sections: [
        {
          categorie: { id: "apporteur", libellePluriel: "Collaborateurs" },
          fiches: fiche ? [fiche] : [],
        },
      ],
      fichesCarte: [],
      indexables: [],
    }),
  };
});

import Page from "../page";

describe("hub équipe — liens de recrutement", () => {
  it("deux liens vers /devenir-commercial-ia, libellé exact", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    const liens = [...html.matchAll(/<a[^>]*href="\/devenir-commercial-ia"[^>]*>([\s\S]*?)<\/a>/g)];
    expect(liens).toHaveLength(2);
    for (const l of liens)
      expect(l[1]!.replace(/<[^>]+>/g, "").trim()).toBe("Rejoindre l&#x27;équipe Axion-IA.com");
  });

  it("décision n° 63 : aucun « indépendant » visible, la ligne de statut est rendue une seule fois", async () => {
    const html = renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));
    const sansLigne = html.replace(
      "Les collaborateurs d&#x27;Axion-IA.com exercent sous leur propre statut professionnel.",
      "",
    );
    expect(sansLigne).not.toMatch(/ind[ée]pendant|freelance/i);
    const occurrences = html.split("exercent sous leur propre statut professionnel.").length - 1;
    expect(occurrences).toBe(1);
  });
});
