// Lot 2-B : « Demandes reçues » du nouvel espace dit la même chose que l'espace actuel. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: h.action("sortie") }));
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../../demandes/garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));
vi.mock("../../demandes/appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));

import type { ContexteEspace } from "../../_vues/contexte";
import { TEXTES_DEMANDES as T } from "../../demandes/textes-demandes";
import type { DemandeEspace } from "../../demandes/types";
import { VueDemandes } from "../../demandes/VueDemandes";
import { VueDemandesV10 } from "../VueDemandesV10";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const BASE = `/apporteur/dossier/${ID}/jeton-de-test`;
const CONTEXTE: ContexteEspace = { mode: "apporteur", id: ID, jeton: "jeton-de-test", base: BASE };
const NOW = new Date("2026-12-16T13:00:00Z");

const simple = (plus: Partial<DemandeEspace> = {}, repriseAt: Date | null = null) =>
  ({
    id: "d1",
    creeAt: new Date("2026-12-16T09:05:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2026-12-16T09:05:00Z"),
      transmiseAt: new Date("2026-12-16T09:05:00Z"),
      fenetreRappelFinAt: new Date("2026-12-16T09:30:00Z"),
      rappelPersonneAt: null,
      repriseAt,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
    },
    emailNonRemis: false,
    entreprise: "Atelier Démo",
    contactNom: "Alex Inventé",
    telephone: "01 00 00 00 00",
    email: "contact@exemple.test",
    ville: null,
    message: null,
    rappelSouhaite: false,
    ...plus,
  }) as DemandeEspace;

const appel = () =>
  simple({
    appel: {
      etat: "offre",
      test: false,
      rappelSouhaite: false,
      fin: new Date(NOW.getTime() + 3_600_000),
      finInitiale: null,
      prolongations: 0,
      faits: { secteur: null, effectif: null, departement: null, besoin: null },
      coordonnees: null,
      messageClientAt: null,
      rendezVousAt: null,
      contact: null,
    },
  });
const offre = () =>
  simple({
    garde: {
      id: "d1",
      majAt: NOW,
      regime: "garde_v3",
      gardeJusquAt: new Date("2026-12-16T17:00:00Z"),
      promesseClientAt: new Date("2026-12-16T18:00:00Z"),
      rappelPersonneAt: null,
      rappelPersonneIssue: null,
      repriseAt: null,
      repriseMotif: null,
      siren: "123456789",
    },
  });

const net = (x: string) => x.replaceAll("&#x27;", "'");
const v10 = (demandes: DemandeEspace[] | null, avecCaseRappel = false) =>
  net(
    renderToStaticMarkup(
      <VueDemandesV10
        dossier={{ id: ID, prenom: "Camille" } as never}
        demandes={demandes}
        maintenant={NOW}
        contexte={CONTEXTE}
        avecCaseRappel={avecCaseRappel}
      />,
    ),
  );
const actuel = (demandes: DemandeEspace[]) =>
  net(
    renderToStaticMarkup(
      <VueDemandes
        demandes={demandes}
        maintenant={NOW}
        id={ID}
        jeton="jeton-de-test"
        base={BASE}
      />,
    ),
  );
const PHRASES = [
  T.enteteRecue,
  T.enteteAppel,
  T.enteteOffre,
  T.enteteFenetre,
  T.entetePasObligation,
  T.entetePasObligationAppel,
];
const entetes = (html: string) => PHRASES.filter((p) => html.includes(p));

describe("en-têtes : les mêmes que l'espace actuel", () => {
  it.each([
    ["appel", [appel()], T.enteteAppel],
    ["offre de priorité", [offre()], T.enteteOffre],
    ["rappel", [simple()], T.enteteFenetre],
  ])("régime %s", (_nom, demandes, attendu) => {
    expect(entetes(v10(demandes))).toEqual(entetes(actuel(demandes)));
    expect(entetes(v10(demandes))).toContain(attendu);
  });
});

describe("demande reprise par l'équipe", () => {
  it("même phrase que l'espace actuel, ni coordonnées ni bouton", () => {
    const d = simple({}, new Date("2026-12-16T12:00:00Z"));
    for (const html of [actuel([d]), v10([d])]) {
      expect(html).toContain(T.axionOccupe);
      expect(html).not.toContain(T.axionRappelle);
      expect(html).not.toContain("01 00 00 00 00");
      expect(html).not.toContain("contact@exemple.test");
      expect(html).not.toContain(T.bouton);
      expect(html).toContain("Atelier Démo");
    }
  });
});

describe("case de rappel", () => {
  it("proposée aussi pour une offre d'appel, sans offre de priorité", () => {
    expect(v10([appel()], true)).toContain("/__rg");
    expect(v10([appel()], false)).not.toContain("/__rg");
  });
});

describe("états vide et erreur", () => {
  it("vide : en-têtes de l'espace actuel ; erreur : aucun en-tête", () => {
    expect(entetes(v10([]))).toEqual(entetes(actuel([])));
    expect(entetes(v10(null))).toEqual([]);
  });
});
