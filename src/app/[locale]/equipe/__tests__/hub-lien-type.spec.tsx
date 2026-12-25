/** F2 (lot L4) : `/fr/equipe` lie le titre d'une section à son hub seulement quand ce hub est indexable. */
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ hubs: [] as unknown[] }));
vi.mock("@/lib/refonte/choix", () => ({
  pageNouvelle: async () => false,
  avecApercu: (_: string, meta: unknown) => meta,
}));
vi.mock("@/lib/equipe/hubs-type-lecture", () => ({ lireHubsIndexables: async () => h.hubs }));
vi.mock("next-intl/server", () => ({ setRequestLocale: () => undefined }));
vi.mock("@/i18n/navigation", () => ({
  Link: ({ href, children }: { href: unknown; children?: ReactNode }) => (
    <a href={typeof href === "string" ? href : "#objet"}>{children}</a>
  ),
}));
vi.mock("@/components/nav/Breadcrumbs", () => ({ Breadcrumbs: () => null }));
vi.mock("@/components/marketing/JsonLdGraph", () => ({ JsonLdGraph: () => null }));
vi.mock("@/components/marketing/FaqAccordion", () => ({ FaqAccordion: () => null }));
vi.mock("@/components/equipe/CarteFrance", () => ({ CarteFrance: () => null }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { miniFicheCarte: "equipe.mini_fiche_carte" },
  interrupteurEquipeActif: async () => false,
}));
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
      total: 0,
    }),
  };
});

import Page from "../page";

const rendre = async () =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ locale: "fr" }) }));

beforeEach(() => {
  h.hubs = [];
});

describe("lien de section vers le hub par type", () => {
  it("interrupteur éteint ou hub non indexable (lecteur vide) : page inchangée, aucun lien", async () => {
    const html = await rendre();
    expect(html).not.toContain("data-lien-hub-type");
    expect(html).not.toContain("/fr/equipe/mise-en-relation");
  });

  it("hub indexable du type `apporteur` : le titre, accordé à la fiche (une collaboratrice), y mène", async () => {
    h.hubs = [{ hubSlug: "mise-en-relation", type: { slug: "apporteur" } }];
    const html = await rendre();
    expect(html).toMatch(
      /<a href="\/fr\/equipe\/mise-en-relation" data-lien-hub-type[^>]*>Collaboratrice<\/a>/,
    );
  });

  it("un hub d'un autre type ne lie pas cette section", async () => {
    h.hubs = [{ hubSlug: "developpement", type: { slug: "developpeur" } }];
    expect(await rendre()).not.toContain("data-lien-hub-type");
  });
});
