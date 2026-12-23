// B6b : les précisions demandées par Axion-IA.com s'affichent en tête de « Ma page web », avant les boutons de l'aperçu.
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
const base = {
  eligible: true,
  slug: null,
  aUnePhoto: true,
  motifPhoto: null,
  prenom: "Marie",
  brouillon: null,
};

function rendre(vue: Partial<VuePageEquipeV2>): string {
  return renderToStaticMarkup(
    <MaPageV2
      dossier={dossier}
      jeton="jeton"
      vue={{ ...base, etat: "apercu_pret", ...vue } as VuePageEquipeV2}
      recherche={{}}
      lienExemple="/x"
    />,
  );
}

describe("précisions dans « Ma page web »", () => {
  it("affiche les phrases des motifs, le mot de Williams et la phrase photo, avant les boutons", () => {
    const html = rendre({
      precisions: {
        motifs: ["Les périodes de votre parcours ne sont pas toutes lisibles."],
        note: "Merci pour votre page.",
        photo: "La photo est nette et bien éclairée.",
      },
    });
    expect(html).toContain("Axion-IA.com vous propose quelques précisions :");
    expect(html).toContain("Les périodes de votre parcours ne sont pas toutes lisibles.");
    expect(html).toContain("Un mot de Williams : ");
    expect(html).toContain("Merci pour votre page.");
    expect(html).toContain("La photo est nette et bien éclairée.");
    expect(html.indexOf("quelques précisions")).toBeLessThan(
      html.indexOf("C&#x27;est bon pour moi"),
    );
    expect(html).not.toMatch(/à corriger|obligatoire|vous devez|dernier délai/i);
  });

  it("sans précisions : aucun bloc", () => {
    expect(rendre({ precisions: null })).not.toContain("quelques précisions");
    expect(rendre({})).not.toContain("quelques précisions");
  });

  it("sans mot ni photo : seulement les motifs", () => {
    const html = rendre({
      precisions: {
        motifs: ["Nous avons une petite question sur votre page."],
        note: null,
        photo: null,
      },
    });
    expect(html).not.toContain("Un mot de Williams");
  });
});
