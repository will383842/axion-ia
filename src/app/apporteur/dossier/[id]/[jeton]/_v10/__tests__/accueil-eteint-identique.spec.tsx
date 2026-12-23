// DS-3 : interrupteur V10 ÉTEINT = la page d'accueil de l'espace rend le même HTML qu'avant le lot, dans
// tous ses états (menu simplifié allumé ou éteint, restreint, à vérifier, dossier en cours). L'instantané
// `__instantanes__/accueil-avant-ds3.html` a été pris sur `main` AVANT la ligne d'aiguillage de
// `page.tsx` : il ne se régénère JAMAIS pour faire passer ce test. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const h = vi.hoisted(() => ({
  dossier: {} as Record<string, unknown>,
  declarations: [] as Array<Record<string, unknown>>,
  avenant: null as { statut: string } | null,
  vigilance: false,
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: vi.fn(async () => h.avenant) } },
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => ({
    dernierJourLe: "31 janvier 2027",
    dernierJourCourt: "31/01/2027",
    preavis: true,
  }),
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  etatLienDossier: vi.fn(async () => "ok"),
  vigilanceDemandeeA: vi.fn(async () => h.vigilance),
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: vi.fn(async () => h.declarations),
}));
vi.mock("@/features/apporteurs-reseau/contrat-pdf", () => ({
  empreinte: () => "",
  texteDuContrat: () => "",
}));
vi.mock("@/features/apporteurs-reseau/signature", async () => {
  const regles = await import("@/features/apporteurs-reseau/signature-regles");
  return {
    etatDeLaPage: regles.etatDeLaPage,
    libelleMotif: regles.libelleMotif,
    manquesDuDossier: regles.manquesDuDossier,
    valeursDuContrat: regles.valeursDuContrat,
    piecesDemandees: () => [],
    piecesDeposables: () => [],
    registreIndisponibleMarque: () => false,
  };
});
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => null),
  lireAnnonceChallenge: vi.fn(async () => null),
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => ({
    entreprises: [],
    horsEntreprise: [],
    virements: [
      {
        numero: "V1",
        echeanceLe: new Date("2027-01-15T10:00:00Z"),
        montants: { htCents: 100000, tvaCents: null, ttcCents: 100000 },
      },
    ],
    pieces: [],
    tronque: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: [
      { cle: "2026-07", libelle: "juil.", verseCents: 0, declarees: 0 },
      { cle: "2026-08", libelle: "août", verseCents: 20000, declarees: 1 },
      { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 0 },
      { cle: "2026-10", libelle: "oct.", verseCents: 50000, declarees: 2 },
      { cle: "2026-11", libelle: "nov.", verseCents: 50000, declarees: 1 },
      { cle: "2026-12", libelle: "déc.", verseCents: 0, declarees: 0 },
    ],
    entonnoir: { declarees: 4, validees: 3, reglees: 2, versees: 2 },
    parType: [],
    verseCentsPeriode: 120000,
    maxVerseCents: 50000,
    maxDeclarees: 2,
    tronque: false,
    vide: false,
  })),
  lireProchainRendezVous: vi.fn(async () => ({
    denomination: "Garage du Pont",
    le: new Date("2026-12-20T09:00:00Z"),
  })),
}));
vi.mock("../../demandes/lecture", () => ({
  lireAccueilDemandes: vi.fn(async () => ({ fenetreOuverte: true, lien: true })),
  fenetreRappelAllumee: vi.fn(async () => true),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: Object.assign(
    vi.fn(async () => {}),
    { $$FORM_ACTION: () => ({ action: "/__se-deconnecter" }) },
  ),
}));
vi.mock("../../DepotPiece", () => ({ DepotPiece: () => <div id="depot-mock" /> }));
vi.mock("../../DossierEnLigne", () => ({ DossierEnLigne: () => <div id="dossier-mock" /> }));
vi.mock("../../ContratLisible", () => ({ ContratLisible: () => null }));
vi.mock("../../MonCompteBancaire", () => ({ MonCompteBancaire: () => <div id="compte-mock" /> }));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    fin4: null,
    demandeId: null,
    etat: { etat: "absente" },
  })),
}));

import Page from "../../page";

const decl = (id: string, etat: string, nom: string) => ({
  id,
  denomination: nom,
  recueAt: new Date("2026-11-02T10:00:00Z"),
  etat,
  jusquAu: etat === "reservee" ? new Date("2027-05-02T10:00:00Z") : null,
  prestation: null,
  horsGrille: false,
});

const DOSSIER_SIGNE = {
  id: ID,
  prenom: "Camille",
  nom: "Martin",
  restreint: false,
  statut: "signe",
  aContratSigne: true,
  ibanSaisi: false,
  pieces: [],
  declarations: [],
};

const params = Promise.resolve({ id: ID, jeton: "jeton-valide" });

async function toutLeRendu(): Promise<string> {
  const sortie: string[] = [];
  const cas: Array<
    [string, Record<string, unknown>, Array<Record<string, unknown>>, string, boolean]
  > = [
    ["signé, menu simplifié, vide", DOSSIER_SIGNE, [], "true", false],
    [
      "signé, menu simplifié, trois entreprises, avenant + attestations + compte",
      DOSSIER_SIGNE,
      [
        decl("a", "a_l_etude", "Boulangerie Test"),
        decl("b", "reservee", "Imprimerie Lumière"),
        decl("c", "expiree", "Garage du Pont"),
        decl("d", "reservee", "Quatrième"),
      ],
      "true",
      true,
    ],
    [
      "signé, ancien accueil",
      { ...DOSSIER_SIGNE, ibanSaisi: true },
      [decl("a", "reservee", "Boulangerie Test")],
      "false",
      true,
    ],
    ["restreint", { ...DOSSIER_SIGNE, restreint: true }, [], "true", true],
    ["à vérifier", { ...DOSSIER_SIGNE, statut: "a_verifier" }, [], "true", false],
    ["dossier en cours", { ...DOSSIER_SIGNE, statut: "dossier_en_cours" }, [], "true", false],
  ];
  for (const [nom, dossier, declarations, fiches, avenant] of cas) {
    h.dossier = dossier;
    h.declarations = declarations;
    h.avenant = avenant ? { statut: "propose" } : null;
    h.vigilance = avenant;
    process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED = fiches;
    process.env.APPORTEUR_CARTE_VISITE_ENABLED = "true";
    sortie.push(`<!-- ${nom} -->\n${renderToStaticMarkup(await Page({ params }))}`);
  }
  return sortie.join("\n") + "\n";
}

describe("accueil de l'espace, interrupteur V10 éteint", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED;
  });
  afterEach(() => {
    delete process.env.APPORTEUR_ESPACE_V10_ENABLED;
    delete process.env.APPORTEUR_ESPACE_V10_PILOTES;
    delete process.env.APPORTEUR_SUPPORTS_FICHES_ENABLED;
    delete process.env.APPORTEUR_CARTE_VISITE_ENABLED;
  });

  it("absent : même HTML qu'avant le lot", async () => {
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/accueil-avant-ds3.html",
    );
  });

  it("« false » et pilote d'un autre apporteur : le même HTML aussi", async () => {
    process.env.APPORTEUR_ESPACE_V10_PILOTES = "un-autre-apporteur";
    await expect(await toutLeRendu()).toMatchFileSnapshot(
      "./__instantanes__/accueil-avant-ds3.html",
    );
  });
});
