// De bout en bout : l'adresse du bouton « Ouvrir la demande » des e-mails mène à la page « Demandes reçues », et son ancre
// désigne un élément présent dans le HTML rendu, interrupteurs `equipe.fenetre_rappel` et `equipe.garde_demandes` éteints.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
const h = vi.hoisted(() => ({
  demandes: [] as unknown[],
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
  dossier: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  v10: false,
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    id: h.dossier,
    statut: "signe",
    prenom: "Camille",
    restreint: false,
  }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => h.v10,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ rappelGardeActif: async () => false }));
vi.mock("../lecture", () => ({
  fenetreRappelAllumee: async () => false,
  lireDemandesPourEspace: async () => h.demandes,
}));
vi.mock("../garde-lecture", () => ({
  gardeAllumee: async () => false,
  avecGardes: async (d: unknown[]) => d,
  existeDemandeAppel: async () => true,
  rappelAppelAllume: async () => false,
}));
vi.mock("../appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: h.action("sortie") }));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));

import { renderEmailTemplate } from "@/lib/email/templates";

import { ETATS_APPEL } from "../appel/contrat-appel";
import DemandesPage from "../page";

const DEMANDE = "11111111-2222-4333-8444-555555555555";
const JETON = "jeton-de-test";
const ESPACE = `https://axion-ia.com/apporteur/dossier/${h.dossier}/${JETON}`;
const NOW = new Date();

const demande = (etat: string) => ({
  id: DEMANDE,
  creeAt: NOW,
  avecCoordonnees: true,
  ligne: { informe: "avec_coordonnees", creeAt: NOW, regime: "appel_v4" },
  emailNonRemis: false,
  entreprise: null,
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: false,
  appel: {
    etat,
    test: false,
    rappelSouhaite: false,
    fin: new Date(NOW.getTime() + 3_600_000),
    finInitiale: null,
    prolongations: etat === "essai" ? 1 : 0,
    faits: { secteur: null, effectif: null, departement: null, besoin: null },
    coordonnees: null,
    messageClientAt: null,
    rendezVousAt: null,
    contact: etat === "contact" ? { faitAt: NOW, reserveeJusqua: null, suite: "a_trancher" } : null,
  },
});

async function hrefDuBouton(gabarit: string, lienEspace: string): Promise<URL> {
  const r = await renderEmailTemplate(gabarit as never, "fr", {
    v: 1,
    demandeId: DEMANDE,
    lienEspace,
    entreprise: "Atelier Démo",
    limite: "jeudi 17 décembre, 18 h",
    dateFin: "14 février 2027",
    question: "Quelle durée ?",
    decision: "appel maintenu",
    motif: "cohérent",
  });
  const href = /href="([^"]*#demande-[^"]*)"/.exec(r.html)?.[1];
  if (!href) throw new Error(`${gabarit} : aucun bouton ancré`);
  return new URL(href);
}

async function rendrePage(): Promise<string> {
  const params = Promise.resolve({ id: h.dossier, jeton: JETON });
  return renderToStaticMarkup(await DemandesPage({ params }));
}

describe.each([
  ["espace actuel", false],
  ["nouvel espace", true],
])("bouton de l'e-mail → ancre de « Demandes reçues » (%s)", (_nom, v10) => {
  beforeEach(() => {
    h.v10 = v10;
  });

  it.each([
    "demande-appel-offre",
    "demande-appel-rappel-offre",
    "demande-appel-coordonnees",
    "demande-appel-reponse",
    "demande-appel-attribuee",
    "demande-appel-question-declaration",
    "demande-appel-decision-declaration",
    "garde-collaborateur-arrivee",
    "garde-collaborateur-rappel",
  ])("%s", async (gabarit) => {
    h.demandes = [demande("offre")];
    for (const espace of [ESPACE, `${ESPACE}/`]) {
      const url = await hrefDuBouton(gabarit, espace);
      expect(url.pathname).toBe(`/apporteur/dossier/${h.dossier}/${JETON}/demandes`);
      expect(await rendrePage()).toContain(`id="${url.hash.slice(1)}"`);
    }
  });

  it.each([...ETATS_APPEL])("état d'appel « %s » : la carte porte l'ancre", async (etat) => {
    h.demandes = [demande(etat)];
    expect(await rendrePage()).toContain(`id="demande-${DEMANDE}"`);
  });

  it("demande sans coordonnées (hors régime appel) : la carte porte aussi l'ancre", async () => {
    h.demandes = [{ ...demande("offre"), appel: undefined, garde: {}, avecCoordonnees: false }];
    const html = await rendrePage();
    expect(html).toContain(`id="demande-${DEMANDE}"`);
    expect(html.includes("data-entetes-demandes")).toBe(v10);
  });

  it("identifiant qui n'est pas un UUID : la page, sans ancre", async () => {
    const r = await renderEmailTemplate("demande-appel-attribuee" as never, "fr", {
      v: 1,
      demandeId: "pas-un-uuid",
      lienEspace: `${ESPACE}/`,
      entreprise: "Atelier Démo",
      limite: "jeudi 17 décembre, 18 h",
    });
    expect(r.html).toContain(`href="${ESPACE}/demandes"`);
  });
});
