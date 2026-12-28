/**
 * Un geste sur les demandes refusé par le serveur le dit à l'écran (jamais une page rechargée sans un mot).
 */
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { lireResultat, resultatPourCarte } from "../appel/lecture-resultat";
import { RefusGeste, RetourRappel } from "../RetourGeste";
import { adresseRetourDemandes } from "../retour-geste";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const DEMANDE = "9f1c2b3a-4d5e-4f60-8a7b-1c2d3e4f5a6b";
const AUTRE = "1f1c2b3a-4d5e-4f60-8a7b-1c2d3e4f5a6b";

const html = (n: React.ReactNode) => renderToStaticMarkup(n).replace(/&#x27;/g, "'");

describe("adresse de retour", () => {
  it("porte un code fermé et la demande ; propre après un succès", () => {
    expect(adresseRetourDemandes(ID, "jeton", { code: "geste_refuse", demandeId: DEMANDE })).toBe(
      `/apporteur/dossier/${ID}/jeton/demandes?geste=geste_refuse&demande=${DEMANDE}#demande-${DEMANDE}`,
    );
    expect(adresseRetourDemandes(ID, "jeton", { code: null, demandeId: DEMANDE })).toBe(
      `/apporteur/dossier/${ID}/jeton/demandes#demande-${DEMANDE}`,
    );
    expect(adresseRetourDemandes(ID, "jeton", { code: "rappel_echec" })).toBe(
      `/apporteur/dossier/${ID}/jeton/demandes?geste=rappel_echec#retour-rappel`,
    );
  });

  it("un lien mal formé ne redirige nulle part", () => {
    expect(adresseRetourDemandes("../x", "jeton", { code: "rappel_echec" })).toBeNull();
    expect(adresseRetourDemandes(ID, "a/b", { code: "rappel_echec" })).toBeNull();
  });
});

describe("lecture et affichage", () => {
  it("le refus s'affiche sur SA demande, jamais sur une autre", () => {
    const lu = lireResultat({ geste: "geste_refuse", demande: DEMANDE });
    expect(html(<RefusGeste lu={lu} demandeId={DEMANDE} />)).toContain(
      "Votre geste n'a pas été enregistré.",
    );
    expect(html(<RefusGeste lu={lu} demandeId={AUTRE} />)).toBe("");
    expect(resultatPourCarte(lu, DEMANDE, {} as never)).toBeNull();
  });

  it("la case de rappel confirme, ou dit l'échec", () => {
    const ok = lireResultat({ geste: "rappel_enregistre" });
    expect(html(<RetourRappel lu={ok} />)).toContain("Votre choix est enregistré.");
    expect(html(<RetourRappel lu={ok} />)).toContain('role="status"');
    const ko = lireResultat({ geste: "rappel_echec" });
    expect(html(<RetourRappel lu={ko} />)).toContain('role="alert"');
  });

  it("un code inconnu, un tableau ou un refus sans demande sont ignorés", () => {
    expect(lireResultat({ geste: "toString" })).toBeNull();
    expect(lireResultat({ geste: ["rappel_echec", "rappel_echec"] })).toBeNull();
    expect(lireResultat({ geste: "geste_refuse" })).toBeNull();
    expect(lireResultat({ geste: "geste_refuse", demande: "pas-un-uuid" })).toBeNull();
  });
});
