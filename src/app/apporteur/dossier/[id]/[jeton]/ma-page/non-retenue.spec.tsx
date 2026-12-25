// Refus d'une page depuis la console : « Ma page web » dit que la page n'a pas été retenue, cite le mot, montre le formulaire.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  useRouter: () => ({ refresh: () => undefined }),
  usePathname: () => "/",
  redirect: vi.fn(),
}));
vi.mock("./actions-v2", () => ({
  annulerRefusAction: vi.fn(),
  refuserMaPageAction: vi.fn(),
  validerApercuAction: vi.fn(),
  enregistrerBrouillonAction: vi.fn(),
  enregistrerBrouillonAutoAction: vi.fn(),
  preparerMaPageAction: vi.fn(),
}));

import type { DossierVue } from "@/features/apporteurs-reseau/donnees";
import type { VuePageEquipeV2 } from "@/features/apporteurs-reseau/page-equipe-lecture";
import { MaPageV2 } from "./MaPageV2";

const dossier = { id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b", prenom: "Marie" } as DossierVue;

function rendre(vue: Partial<VuePageEquipeV2>): string {
  return renderToStaticMarkup(
    <MaPageV2
      dossier={dossier}
      jeton="jeton"
      vue={
        {
          eligible: true,
          slug: null,
          aUnePhoto: true,
          motifPhoto: null,
          prenom: "Marie",
          brouillon: null,
          etat: "non_retenue",
          ...vue,
        } as VuePageEquipeV2
      }
      recherche={{}}
      lienExemple="/x"
    />,
  );
}

describe("état non_retenue dans « Ma page web »", () => {
  const html = rendre({ nonRetenue: { note: "Dites-nous en plus sur votre parcours." } });

  it("affiche la phrase du refus avec le mot de l'administrateur", () => {
    const texte = html.replace(/&#x27;/g, "'");
    expect(texte).toContain(
      "Votre page n'a pas été retenue en l'état. Le mot d'Axion-IA.com : « Dites-nous en plus sur votre parcours ». Vous pouvez la modifier et la renvoyer.",
    );
  });

  it("ne dit plus que la page est chez Axion-IA.com et montre le formulaire", () => {
    expect(html).not.toContain("Votre page est chez Axion-IA.com");
    expect(html).toContain("<form");
  });
});

describe("refus d'une fiche qui attend aussi un nouvel accord", () => {
  const html = rendre({
    etat: "accord_a_renouveler",
    nonRetenue: { note: "Dites-nous en plus." },
  }).replace(/&#x27;/g, "'");

  it("montre le mot ET la demande de nouvel accord", () => {
    expect(html).toContain("Le mot d'Axion-IA.com : « Dites-nous en plus ».");
    expect(html).toContain("Votre page attend un nouvel accord");
  });

  it("sans mot, aucune phrase de refus", () => {
    const h = rendre({ etat: "accord_a_renouveler" });
    expect(h).not.toContain("Le mot d");
  });
});

describe("page retirée", () => {
  it("l'espace le dit en une phrase, sans adresse de retrait ni motif", () => {
    const h = rendre({ etat: "retiree", nonRetenue: null });
    expect(h).toContain("Votre page web est retirée.");
    expect(h).toContain("<form");
  });
  it("une page jamais créée ne dit rien de tel", () => {
    expect(rendre({ etat: "aucune" })).not.toContain("est retirée");
  });
});
