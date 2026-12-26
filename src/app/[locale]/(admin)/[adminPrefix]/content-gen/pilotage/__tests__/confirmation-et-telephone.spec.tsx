import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/actions/content-gen/pilotage-decider", () => ({
  validerPropositionSeo: async () => {},
  refuserPropositionSeo: async () => {},
  annulerEnMesureSeo: async () => {},
}));

vi.mock("@/server/actions/content-gen/pilotage-maj-articles", () => ({
  validerMajArticle: async () => {},
  refuserMajArticle: async () => {},
}));

import { EnMesure } from "../_v2/EnMesure";
import { MajArticles } from "../_v2/MajArticles";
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
  titre: "Un exemple d'article",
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

  it("Valider une mise à jour d'article (payant) : la question le dit avant le bouton", () => {
    const l = {
      slug: "exemple",
      source: "declin" as const,
      semaine: "2026-W49",
      etat: "a_valider" as const,
      gainClics: 3,
      motif: "",
    };
    const h = renderToStaticMarkup(<MajArticles autorise donnees={{ actif: true, lignes: [l] }} />);
    // Tableau et fiche téléphone : dans les deux, le seul bouton qui paie est derrière le résumé.
    expect(h.match(/<summary[^>]*>Valider la mise à jour<\/summary>/g)).toHaveLength(2);
    expect(h).not.toMatch(/<button[^>]*>Valider la mise à jour/);
    expect(h).toContain("PAYANTE");
    expect(h).toContain("Oui, réécriture payante");
    // Éditeur : le geste payant n'est pas dans la page ; Refuser reste.
    const e = renderToStaticMarkup(
      <MajArticles autorise={false} donnees={{ actif: true, lignes: [l] }} />,
    );
    expect(e).not.toContain("Valider la mise à jour");
    expect(e).not.toContain("Oui, réécriture payante");
    expect(e.match(/>Refuser<\/button>/g)).toHaveLength(2);
    expect(e).toContain("seul un administrateur");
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
    // Titre ET adresse, dans le tableau comme dans la fiche du téléphone.
    expect(h.match(/Un exemple d&#x27;article/g)).toHaveLength(2);
    expect(h.match(/\/fr\/blog\/exemple/g)).toHaveLength(2);
  });
});
