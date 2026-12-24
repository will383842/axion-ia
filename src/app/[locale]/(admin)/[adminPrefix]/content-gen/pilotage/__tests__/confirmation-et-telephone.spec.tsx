import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));

import { EnMesure } from "../_v2/EnMesure";
import { Propositions } from "../_v2/Propositions";

const proposition = {
  id: "p1",
  page: "/fr/blog/exemple",
  champ: "metaTitle",
  ancien: "Ancien",
  propose: "Nouveau",
  raison: null,
  proposeeLe: "2026-12-01",
};
const enMesure = {
  id: "m1",
  page: "/fr/blog/exemple",
  champ: "metaTitle",
  etat: "appliquee",
  appliqueeLe: "2026-12-01",
  echeance: "2026-12-29",
  annulable: true,
  recette: null,
  verdict: null,
};

describe("Valider et Annuler demandent une confirmation", () => {
  it("Valider : le bouton qui publie n'est atteint qu'après le résumé « Valider »", () => {
    const h = renderToStaticMarkup(<Propositions lignes={[proposition]} />);
    expect(h).toContain("<details");
    expect(h).toContain("Publier ce texte sur le site maintenant ?");
    expect(h).toContain("Oui, publier sur le site");
    // « Refuser » ne change rien : un seul clic suffit.
    expect(h).toContain("Refuser");
  });

  it("Annuler : la remise de l'ancien texte demande aussi une confirmation", () => {
    const h = renderToStaticMarkup(<EnMesure lignes={[enMesure]} />);
    expect(h).toContain("Remettre l&#x27;ancien texte sur le site maintenant ?");
    expect(h).toContain("Oui, remettre l&#x27;ancien texte");
  });
});

describe("téléphone : les décisions ne dépendent pas du défilement latéral", () => {
  it("une fiche par proposition, visible sous 768 px, tableau masqué", () => {
    const h = renderToStaticMarkup(<Propositions lignes={[proposition]} />);
    expect(h).toContain("md:hidden");
    expect(h).toContain("hidden md:block");
    expect(h).toContain("Texte proposé : Nouveau");
  });
  it("En mesure : idem", () => {
    const h = renderToStaticMarkup(<EnMesure lignes={[enMesure]} />);
    expect(h).toContain("md:hidden");
    expect(h).toContain("fin de la mesure le 29/12/2026");
  });
});
