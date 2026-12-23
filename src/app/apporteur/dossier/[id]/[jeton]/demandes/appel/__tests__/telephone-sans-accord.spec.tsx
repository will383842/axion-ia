import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { vueCarteAppel } from "../appel-vue";
import { CarteAppel } from "../CarteAppel";
import type { AppelEspace } from "../contrat-appel";
import { CAS_APPEL, CREE_AT, MAINTENANT, MARQUEURS } from "./demo/cas-appel";

/**
 * Le numéro du client n'est montré que s'il a accepté d'être rappelé. La règle vaut pour TOUS les états qui portent
 * des coordonnées : prise, essai, et contact noté (« J'ai parlé au client » par écrit ne donne pas l'accord).
 */
function rendu(appel: AppelEspace) {
  return renderToStaticMarkup(
    <CarteAppel
      appel={appel}
      creeAt={CREE_AT}
      maintenant={MAINTENANT}
      demandeId="d1"
      peutAgir
      resultat={null}
      gestePrendre={<button>PRENDRE-X</button>}
      gesteContact={<button>CONTACT-X</button>}
      gesteEssai={<button>ESSAI-X</button>}
      gesteMessage={<button>MESSAGE-X</button>}
      lienEcrire="/ecrire"
    />,
  );
}

const ETATS = [
  "pris",
  "essai_1_avant",
  "essai_1_apres",
  "contact_reservee",
  "contact_fiche",
  "contact_a_trancher",
] as const;

describe("téléphone du client selon son accord, dans chaque état de la carte", () => {
  for (const cle of ETATS) {
    it(`${cle} : sans accord (faux ou inconnu), le numéro n'est ni affiché ni dans la vue`, () => {
      const base = (CAS_APPEL as Record<string, AppelEspace>)[cle];
      expect(base, `cas ${cle} absent des exemples`).toBeTruthy();
      for (const accord of [false, undefined]) {
        const appel = { ...base, rappelSouhaite: accord } as AppelEspace;
        expect(rendu(appel)).not.toContain(MARQUEURS.telephone);
        expect(vueCarteAppel(appel, MAINTENANT, true).coordonnees?.telephone ?? null).toBeNull();
      }
    });

    it(`${cle} : avec accord, le numéro reste`, () => {
      const base = (CAS_APPEL as Record<string, AppelEspace>)[cle];
      const appel = { ...base, rappelSouhaite: true } as AppelEspace;
      expect(vueCarteAppel(appel, MAINTENANT, true).coordonnees?.telephone).toBe(
        MARQUEURS.telephone,
      );
    });
  }
});
