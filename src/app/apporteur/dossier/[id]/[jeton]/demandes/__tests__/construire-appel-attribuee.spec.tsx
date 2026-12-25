/** Demande confiée à la même personne par Axion-IA.com (`appel_etat = attribuee`) : la carte dit « à vous ». */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {} }) }));

import { vueCarteAppel } from "../appel/appel-vue";
import { CarteAppel } from "../appel/CarteAppel";
import { construireAppel, type EntreeAppel } from "../appel/construire-appel";

const MAINTENANT = new Date("2026-12-21T11:00:00Z");
const COORD: EntreeAppel["coordonnees"] = {
  entreprise: "Entreprise Essai",
  contact: "Nom Essai",
  ville: "Ville",
  telephone: "0600000000",
  email: "client@example.invalid",
  message: null,
};

function entree(o: Partial<EntreeAppel> = {}): EntreeAppel {
  return {
    regime: "appel_v4",
    appelEtat: "attribuee",
    appelPrisAt: new Date("2026-12-21T10:00:00Z"),
    appelJusquAt: new Date("2026-12-21T12:00:00Z"),
    appelProlongations: 0,
    appelContactId: null,
    repriseAt: null,
    test: false,
    coordonnees: COORD,
    faits: null,
    ...o,
  };
}

function rendu(e: EntreeAppel, lienSuite: string | undefined = "/suite") {
  const appel = construireAppel(e, MAINTENANT)!;
  return renderToStaticMarkup(
    <CarteAppel
      appel={appel}
      creeAt={new Date("2026-12-21T09:00:00Z")}
      maintenant={MAINTENANT}
      demandeId="d1"
      peutAgir
      lienEcrire="/ecrire"
      {...(lienSuite ? { lienSuite } : {})}
    />,
  );
}

describe("état « attribuée » de la carte d'appel", () => {
  it("n'est plus « inconnu » : état propre, jamais « Axion-IA.com s'en occupe »", () => {
    const a = construireAppel(entree(), MAINTENANT);
    expect(a?.etat).toBe("attribuee");
    const h = rendu(entree());
    expect(h).toContain("Cette demande est à vous.");
    expect(h).not.toContain("s&#x27;occupe");
    expect(h).not.toContain("s'occupe");
  });

  it("un seul bouton principal, vers la suite existante", () => {
    const h = rendu(entree({ rappelSouhaite: true }));
    expect(h.match(/data-action-principale/g)).toHaveLength(1);
    expect(h).toContain('href="/suite"');
    expect(h).toContain("Voir mon entreprise");
  });

  it("pas de lien de suite : aucun bouton (console en lecture seule)", () => {
    const h = rendu(entree(), "");
    expect(h).not.toContain("data-action-principale");
  });

  it("coordonnées : la règle unique s'applique (offre jamais prise = masquées)", () => {
    const masquees = construireAppel(entree({ appelPrisAt: null }), MAINTENANT);
    expect(masquees?.coordonnees).toBeNull();
    const visibles = construireAppel(entree(), MAINTENANT);
    expect(visibles?.coordonnees?.entreprise).toBe("Entreprise Essai");
  });

  it("téléphone : seulement si le client a accepté d'être rappelé", () => {
    const sans = construireAppel(entree({ rappelSouhaite: false }), MAINTENANT)!;
    expect(vueCarteAppel(sans, MAINTENANT, true).coordonnees?.telephone ?? null).toBeNull();
    expect(rendu(entree({ rappelSouhaite: false }))).not.toContain("0600000000");
    expect(rendu(entree({ rappelSouhaite: false }))).not.toContain("06 00 00 00 00");
    const avec = construireAppel(entree({ rappelSouhaite: true }), MAINTENANT)!;
    expect(vueCarteAppel(avec, MAINTENANT, true).lien.appeler).toBe("tel:0600000000");
  });

  it("une reprise posée reste prioritaire (comportement inchangé)", () => {
    const a = construireAppel(entree({ repriseAt: new Date("2026-12-21T10:30:00Z") }), MAINTENANT);
    expect(a?.etat).toBe("reprise_equipe");
  });
});
