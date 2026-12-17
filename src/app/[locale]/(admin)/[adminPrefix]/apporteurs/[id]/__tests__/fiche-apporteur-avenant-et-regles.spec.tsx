/**
 * Fiche d'un apporteur : la version du contrat signé s'enrichit de l'avenant 2.8 (enregistré ou
 * accepté), et chaque présentation porte la règle qui la gouverne (silence 2.6 ou rendez-vous).
 *
 * VRAIE page, VRAIE `gardePage`, session et lectures doublées.
 */

import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { dateEffetAvenant } from "@/features/apporteurs-reseau/regle-attribution";

const d = vi.hoisted(() => ({
  session: null as unknown,
  avenant: null as null | {
    eligibilite: boolean;
    versionSignee: string | null;
    ligne: {
      id: string;
      statut: string;
      proposeAt: Date;
      relanceAt: Date | null;
      accepteAt: Date | null;
      enregistreAt: Date | null;
      aPreuve: boolean;
      pdfCle: string | null;
    } | null;
    relancePossible: boolean;
    enregistrable: boolean;
  },
  reservations: new Map<string, { regle: string }>(),
}));

vi.mock("@/auth", () => ({ auth: () => Promise.resolve(d.session) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`NEXT_REDIRECT ${url}`);
  },
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));
vi.mock("@/features/apporteurs-reseau/actions-apporteurs", () => ({
  jugerPieceAction: vi.fn(),
  decisionDossierAction: vi.fn(),
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocsFiche", () => ({
  EnvoiLienDossier: () => null,
  ParrainEtNote: () => null,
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
vi.mock("@/components/admin/apporteurs/fiche/ChangerRegimeTva", () => ({
  ChangerRegimeTva: () => null,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/messages-recus", () => ({
  lireMessagesRecus: async () => [],
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocPageProvisoire", () => ({
  BlocPageProvisoire: () => <span>[[BlocPageProvisoire]]</span>,
}));
vi.mock("@/components/admin/apporteurs/fiche/RetraitDuReseau", () => ({
  RetraitDuReseau: () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenant", () => ({
  BlocAvenant: () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant-page/proposition", () => ({
  lireAvenantPageConsole: async () => null,
}));
vi.mock("@/components/admin/apporteurs/fiche/BlocAvenantPage", () => ({
  BlocAvenantPage: () => null,
}));
vi.mock("@/features/apporteurs-reseau/avenant/console", () => ({
  lireAvenantPourLaConsole: async () => d.avenant,
}));
// La règle de chaque présentation est celle de sa ligne de réservation (façon console).
vi.mock("@/features/apporteurs-reseau/reservation-presentation", () => ({
  lireReservations: async (ids: readonly string[]) =>
    new Map<string, { regle: string }>(
      ids
        .filter((id) => d.reservations.has(id))
        .map((id) => [id, d.reservations.get(id)!] as const),
    ),
  suitLaRegleRendezVous: (r: { regle?: string } | null | undefined) => r?.regle === "rendez_vous",
}));
vi.mock("@/features/apporteurs-reseau/retrait", () => ({
  retraitDe: async () => null,
  etatSuppression: async () => null,
  refusSuppression: () => null,
}));
vi.mock("@/features/apporteurs-reseau/requetes-console", async () => {
  const fiche = {
    dossier: {
      id: "8a1c2f3e-1111-4222-8333-444455556666",
      statut: "signe",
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
      signeParApporteurAt: new Date("2026-10-01T10:00:00Z"),
      signeParSocieteAt: new Date("2026-10-02T10:00:00Z"),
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
    signature: { version: "2.6" },
    entreprises: [
      {
        id: "avant-effet",
        denomination: "Avant l'avenant",
        siren: "111111111",
        statut: "reservee",
        recueAt: new Date("2026-10-20T09:00:00Z"),
        confirmeeAt: null,
        protegeeJusquAt: null,
        prolongeeAt: null,
      },
      {
        id: "apres-effet",
        denomination: "Après l'avenant",
        siren: "222222222",
        statut: "reservee",
        recueAt: new Date("2026-11-10T09:00:00Z"),
        confirmeeAt: null,
        protegeeJusquAt: null,
        prolongeeAt: null,
      },
    ],
    commissions: [],
    vigilance: { cumulCents: 0, seuilCents: 500000, piecesConformes: false, piecesEnAttente: 0 },
  };
  return {
    LIBELLE_STATUT_APPORTEUR: { signe: "Signé" },
    lireFicheApporteur: () => Promise.resolve(fiche),
    lirePiecesHistorique: () => Promise.resolve([]),
    lirePhotoCourante: () => Promise.resolve(null),
    lireChangementsRegimeTva: async () => [],
    lireHistoriqueEmailsApporteur: async () => [],
    lireHistoriqueEmailsApporteurDetail: async () => ({ emails: [], tronque: false, adresses: [] }),
  };
});

// Suivi d'envoi du bloc « Contrat et documents » : lu au journal des e-mails, hors du sujet.
vi.mock("@/features/apporteurs-reseau/suivi-envoi-contrat", () => ({
  lireSuiviDemandePieces: async () => null,
  lireSuiviEnvoiContrat: async () => ({ envoiDossier: null, envoiEspace: null, relances: [] }),
}));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/apporteurs/[id]/page";

const EFFET = new Date("2026-11-02T09:00:00Z");

function avenant(statut: "enregistre" | "accepte") {
  return {
    eligibilite: false,
    versionSignee: "2.6",
    ligne: {
      id: "av1",
      statut,
      proposeAt: new Date("2026-10-10T09:00:00Z"),
      relanceAt: null,
      accepteAt: new Date("2026-10-25T09:00:00Z"),
      enregistreAt: statut === "enregistre" ? EFFET : null,
      aPreuve: true,
      pdfCle: null,
    },
    relancePossible: false,
    enregistrable: statut === "accepte",
  };
}

/** La règle de chaque présentation suit la date d'effet de l'avenant enregistré. */
function reglerReservations() {
  const effet = dateEffetAvenant(d.avenant?.ligne ?? null);
  const parDate: Array<readonly [string, Date]> = [
    ["avant-effet", new Date("2026-10-20T09:00:00Z")],
    ["apres-effet", new Date("2026-11-10T09:00:00Z")],
  ];
  d.reservations = new Map<string, { regle: string }>(
    effet
      ? parDate
          .filter(([, recueAt]) => recueAt.getTime() >= effet.getTime())
          .map(([id]) => [id, { regle: "rendez_vous" }] as const)
      : [],
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  d.avenant = null;
  d.reservations = new Map();
});

async function rendre(): Promise<string> {
  d.session = { user: { id: "u1", role: "admin" } };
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

describe("fiche apporteur : version du contrat avec avenant 2.8", () => {
  it("avenant enregistré : « 2.6 → 2.8 (avenant du 2 nov. 2026) », en heure de Paris", async () => {
    d.avenant = avenant("enregistre");
    const html = await rendre();
    expect(html).toContain("2.6 → 2.8 (avenant du 2 nov. 2026)");
  });

  it("avenant accepté : « 2.6 (avenant 2.8 accepté, à enregistrer) »", async () => {
    d.avenant = avenant("accepte");
    const html = await rendre();
    expect(html).toContain("2.6 (avenant 2.8 accepté, à enregistrer)");
  });

  it("sans avenant : la version seule, comme avant", async () => {
    const html = await rendre();
    expect(html).toContain("Contrat 2.6");
    expect(html).not.toContain("avenant du");
    expect(html).not.toContain("accepté, à enregistrer");
  });
});

describe("fiche apporteur : règle affichée par présentation", () => {
  it("présentation avant la date d'effet : règle 2.6 (silence)", async () => {
    d.avenant = avenant("enregistre");
    reglerReservations();
    const html = await rendre();
    expect(html).toContain("Avant l&#x27;avenant");
    expect(html).toContain("règle 2.6 (silence)");
  });

  it("présentation après la date d'effet : règle du rendez-vous", async () => {
    d.avenant = avenant("enregistre");
    reglerReservations();
    const html = await rendre();
    expect(html).toContain("Après l&#x27;avenant");
    expect(html).toContain("règle du rendez-vous");
  });
});
