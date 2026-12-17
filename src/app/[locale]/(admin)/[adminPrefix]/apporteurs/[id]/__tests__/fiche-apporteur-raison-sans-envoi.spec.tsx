/**
 * Fiche apporteur — le bloc « Contrat et documents » dit POURQUOI plus rien ne peut partir
 * (retrait, refus, contrat terminé) et n'affiche alors aucun bouton. Un dossier en cours, lui,
 * garde ses boutons. VRAIE page, VRAI `EnvoiLienDossier`, lectures doublées.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const d = vi.hoisted(() => ({
  statut: "dossier_en_cours",
  retrait: null as Date | null,
  suivi: { envoiDossier: null, envoiEspace: null, relances: [] as number[] },
}));

const fiches = vi.hoisted(() => ({
  lireFicheApporteur: vi.fn(),
  lirePiecesHistorique: () => Promise.resolve([]),
  lirePhotoCourante: () => Promise.resolve(null),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve({ user: { id: "u1", role: "admin" } }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
// Le bloc réel importe les mêmes actions ; aucune n'est appelée au rendu.
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  apercuLienAction: vi.fn(),
  enregistrerNoteAction: vi.fn(),
  envoyerLienAction: vi.fn(),
  ouvrirDossierManuelAction: vi.fn(),
  rattacherParrainAction: vi.fn(),
  rechercherCandidatsApporteursAction: vi.fn(),
  renvoyerContratSigneAction: vi.fn(),
  revoquerEtRenvoyerLienAction: vi.fn(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) => (
    <a href={href}>{children}</a>
  ),
}));
vi.mock("@/components/admin/apporteurs/fiche/DecisionDossier", () => ({
  DecisionDossier: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/NomEtEntreprise", () => ({
  NomEtEntreprise: () => null,
  NomEtEntrepriseEnCours: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/FinDeVieEtVigilance", () => ({
  CumulVigilance: () => null,
  FinDeVie: () => null,
  SoldeNegatifFiche: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/ChangerRegimeTva", () => ({
  ChangerRegimeTva: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenant", () => ({ BlocAvenant: () => null }));
vi.mock("@/components/admin/apporteurs/fiche/PiecesVerification", () => ({
  PiecesVerification: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/RelevesMensuels", () => ({
  RelevesMensuels: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/HistoriqueEmails", () => ({
  HistoriqueEmails: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/MessagesRecus", () => ({
  MessagesRecus: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/LienArchive", () => ({ LienArchive: () => null }));
vi.mock("@/features/apporteurs-reseau/rendez-vous-calendly-de-la-fiche", () => ({
  lireRendezVousCalendlyDeLaFiche: async () => ({ etat: "sans_dossier" }),
}));
vi.mock("@/features/apporteurs-reseau/solde-negatif", () => ({
  lireSoldeNegatif: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/siret-apporteur", () => ({ siretDe: async () => null }));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/statistiques", () => ({
  lireRelevesDeLApporteur: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/messages-recus", () => ({
  lireMessagesRecus: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition", () => ({
  lireAvenantPageConsole: async () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenantPage", () => ({
  BlocAvenantPage: () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireAvenantPourLaConsole: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  suitLaRegleRendezVous: () => false,
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => d.retrait,
  etatSuppression: async () => null,
  refusSuppression: () => null,
  argentEnJeu: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviDemandePieces: async () => null,
  lireSuiviEnvoiContrat: async () => d.suivi,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", () => ({
  LIBELLE_STATUT_APPORTEUR: { dossier_en_cours: "Dossier en cours" },
  lireFicheApporteur: () => fiches.lireFicheApporteur(),
  lirePiecesHistorique: () => Promise.resolve([]),
  lirePhotoCourante: () => Promise.resolve(null),
  lireChangementsRegimeTva: async () => [],
  lireHistoriqueEmailsApporteur: async () => [],
  lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";

function fiche(statut: string) {
  return {
    dossier: {
      id: "8a1c2f3e-1111-4222-8333-444455556666",
      statut,
      prenom: "Camille",
      nom: "Durand",
      email: "camille.durand@exemple.test",
      telephone: "0611223344",
      siren: "123456789",
      denomination: "Durand Conseil",
      adresse: "12 rue des Lilas, 69003 Lyon",
      codeNaf: "7022Z",
      statutJuridique: "ei",
      regimeTva: "franchise",
      numeroTva: null,
      ibanMasque: "FR76 •••• •••• 1234",
      declarations: {},
      dernierMessage: null,
      signeParApporteurAt: null,
      signeParSocieteAt: null,
      pieces: [],
    },
    piecesPurgeesIds: [],
    aContratApporteur: false,
    aContratSigne: false,
    submissionId: null,
    creeAt: new Date("2026-09-30T08:05:00Z"),
    filleuls: [],
    parrainsPossibles: [],
    parrainId: null,
    noteInterne: null,
    signature: null,
    entreprises: [],
    commissions: [],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  d.statut = "dossier_en_cours";
  d.retrait = null;
  fiches.lireFicheApporteur.mockImplementation(async () => fiche(d.statut));
});

async function rendre(): Promise<string> {
  // Refonte lot 2 : la fiche est découpée en onglets (`?onglet=`) et seul l'onglet actif est lu.
  // Ces attentes portent sur le CONTENU de la fiche, pas sur l'onglet : on rend les six.
  let html = "";
  for (const onglet of ["dossier", "contrat", "activite", "echanges", "reseau", "fin"]) {
    const element = await Page({
      params: Promise.resolve({
        adminPrefix: "console",
        id: "8a1c2f3e-1111-4222-8333-444455556666",
      }),
      searchParams: Promise.resolve({ onglet }),
    });
    html += renderToStaticMarkup(element);
  }
  return html;
}

const BOUTON_CONTRAT = "Envoyer le contrat et les documents";

describe("fiche apporteur : pourquoi plus rien ne part", () => {
  it("dossier refusé : le motif exact, aucun bouton", async () => {
    d.statut = "refuse";
    const html = await rendre();
    expect(html).toContain("Dossier refusé : plus rien ne peut être envoyé depuis cette fiche.");
    expect(html).not.toContain(BOUTON_CONTRAT);
    expect(html).not.toContain("Envoyer le lien de son espace");
  });

  it("contrat terminé (résilié) : le motif exact, aucun bouton", async () => {
    d.statut = "resilie";
    const html = await rendre();
    expect(html).toContain("Contrat terminé : plus rien ne peut être envoyé depuis cette fiche.");
    expect(html).not.toContain(BOUTON_CONTRAT);
  });

  it("fiche retirée du réseau : le motif exact, aucun bouton", async () => {
    d.retrait = new Date("2026-10-12T09:00:00Z");
    const html = await rendre();
    expect(html).toContain(
      "Cette fiche est retirée du réseau : remettez-la dans le réseau pour envoyer.",
    );
    expect(html).not.toContain(BOUTON_CONTRAT);
  });

  it("dossier en cours : aucun motif, les boutons sont là", async () => {
    const html = await rendre();
    expect(html).not.toContain("plus rien ne peut être envoyé");
    expect(html).not.toContain("retirée du réseau");
    expect(html).toContain(BOUTON_CONTRAT);
  });
});
