// Lot 5-D11 : l'aperçu de la console rend les MÊMES composants que l'espace. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));

import { VosChallenges } from "@/app/apporteur/dossier/[id]/[jeton]/_v10/challenge/VosChallenges";
import type { VueEncartChallenge } from "@/features/apporteurs-reseau/challenge-donnees";

import { EncartApercu, type ApercuAccueil } from "../EncartApercu";

const VUE: VueEncartChallenge = {
  id: "c-essai",
  titre: "Challenge de test",
  produit: "journee-ia",
  seuil: 3,
  primeHtCents: 11100,
  debutLe: "2031-05-01",
  finLe: "2031-05-31",
  paiementJusquAu: "2031-07-15",
  affiche: null,
};
const PALIERS = [
  { marche: 1, seuil: 3, montantHtCents: 11100 },
  { marche: 2, seuil: 7, montantHtCents: 44400 },
];
const ACCUEIL: ApercuAccueil = {
  paliers: PALIERS,
  acceptationDemandee: false,
  reglement: "R",
  niveau: "mensuel",
  typeLigne: "marches",
  cumulMention: false,
};

const rendre = (accueil?: ApercuAccueil | null) =>
  renderToStaticMarkup(<EncartApercu vue={VUE} accueil={accueil} />);
/** Ce que l'espace rend pour la même carte, avant le début. */
const espace = renderToStaticMarkup(
  <VosChallenges
    challenges={[
      {
        vue: VUE,
        moment: "a_venir",
        arreteLe: null,
        paliers: PALIERS,
        aujourdhui: VUE.debutLe,
        acceptation: { demandee: false },
        aAccepter: false,
        avancement: null,
        replie: false,
        recompenses: [],
      },
    ]}
    contexte={{ mode: "console", id: VUE.id, base: "" }}
  />,
);

describe("aperçu « comme l'apporteur »", () => {
  it("avant le début : exactement la section de l'espace", () => {
    expect(rendre(ACCUEIL)).toContain(espace);
  });

  it("avec avancement : marqué « exemple », le plus haut atteint seul « en cours de vérification », aucun lien actif", () => {
    const html = rendre({
      ...ACCUEIL,
      paliers: [...PALIERS, { marche: 3, seuil: 9, montantHtCents: 55500 }],
    });
    const exemple = html.slice(html.indexOf('aria-label="Exemple : avancement inventé"'));
    expect(exemple).toContain("ces Journées et cette prime sont inventées.");
    expect(exemple).toContain("Entreprise d&#x27;exemple 7");
    expect(exemple).not.toContain("Entreprise d&#x27;exemple 8");
    expect(exemple.match(/data-marche="enregistree"/g)).toHaveLength(2);
    expect(exemple.match(/data-marche="neutre"/g)).toHaveLength(1);
    // Prime constatée, pas encore validée : la carte le dit comme dans l'espace.
    expect(exemple.match(/Prime en cours de vérification/g)).toHaveLength(1);
    expect(exemple).not.toContain("Prime enregistrée");
    expect(exemple.match(/Niveau atteint/g)).toHaveLength(1);
    expect(exemple).not.toContain("À verser au plus tard");
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("<form");
  });

  it("accord demandé : la carte le dit comme dans l'espace", () => {
    expect(rendre({ ...ACCUEIL, acceptationDemandee: true })).toContain(
      "Votre accord est demandé avant tout versement.",
    );
  });

  it("genre sans carte dans l'espace, ou sans relevé : rien n'est inventé", () => {
    expect(rendre({ ...ACCUEIL, niveau: "cooptation" })).not.toContain("data-vos-challenges");
    expect(rendre({ ...ACCUEIL, niveau: null })).not.toContain("avancement inventé");
    expect(rendre({ ...ACCUEIL, paliers: null })).not.toContain("avancement inventé");
  });

  it("challenge à taire : l'alerte seule, aucun aperçu", () => {
    const html = renderToStaticMarkup(
      <EncartApercu vue={{ ...VUE, aTaire: true }} accueil={ACCUEIL} />,
    );
    expect(html).toContain("Les apporteurs ne voient pas ce challenge");
    expect(html).not.toContain("data-vos-challenges");
  });

  it("règlement sans décompte : aucun compte, seulement l'aperçu d'avant le début", () => {
    const html = rendre({
      ...ACCUEIL,
      reglement: "Article 8. Axion-IA.com ne vous communique aucun décompte de votre activité.",
    });
    expect(html).toContain("Avant le début");
    expect(html).not.toContain("avancement inventé");
    expect(html).not.toContain("data-releve");
    expect(html).not.toContain("Vos Journées IA comptées");
  });

  it("sans `accueil` (réglage éteint) : l'encart seul, comme avant", () => {
    expect(rendre(null)).toBe(rendre(undefined));
    expect(rendre()).not.toContain("data-vos-challenges");
    expect(rendre().endsWith("Lire le règlement</p></div>")).toBe(true);
  });
});
