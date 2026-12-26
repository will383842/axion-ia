// Défauts D2 et D4 de l'audit E2E-PARCOURS-MANQUANTS (04/12/2026). Montage repris de
// `l-accueil-montre-encart-et-annonce.spec.tsx`. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

/** Le challenge publié du mois en cours, tel que `lireEncartChallenge` le renvoie. */
const EN_COURS = {
  id: "0a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
  titre: "Challenge de novembre",
  produit: "journee-ia",
  seuil: 10,
  primeHtCents: 200_000,
  debutLe: "2026-11-01",
  finLe: "2026-11-30",
  paiementJusquAu: null,
} as const;

/** Le challenge du mois suivant, tel que `lireAnnonceChallenge` le renvoie : un AUTRE titre. */
const A_VENIR = {
  id: "1b2c3d4e-5f6a-4b7c-8d9e-0f1a2b3c4d5e",
  titre: "Challenge de décembre",
  produit: "journee-ia",
  seuil: 5,
  primeHtCents: 100_000,
  debutLe: "2026-12-01",
  finLe: "2026-12-31",
  paiementJusquAu: null,
} as const;

const h = vi.hoisted(() => ({
  virements: [] as Array<{
    numero: string;
    echeanceLe: Date;
    montants: { htCents: number; tvaCents: number | null; ttcCents: number } | null;
  }>,
  declarations: [] as Array<Record<string, unknown>>,
  rendezVous: null as { denomination: string; le: Date } | null,
  verseCentsPeriode: 0,
  encart: null as Record<string, unknown> | null,
  annonce: null as Record<string, unknown> | null,
  dossier: {} as Record<string, unknown>,
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("next/navigation", () => ({
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: vi.fn(async () => h.dossier),
  vigilanceDemandeeA: vi.fn(async () => false),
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
  };
});
// Les deux lectures du challenge : chacune sa vue, deux challenges DIFFÉRENTS.
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: vi.fn(async () => h.encart),
  lireAnnonceChallenge: vi.fn(async () => h.annonce),
}));
// Interrupteur « Mes commissions » allumé : l'état de compte est lu, la vue peut être vide.
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: vi.fn(async () => ({
    entreprises: [],
    horsEntreprise: [],
    virements: h.virements,
    pieces: [],
    tronque: false,
  })),
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: vi.fn(async () => ({
    periode: 12,
    mois: [
      { cle: "2026-06", libelle: "juin", verseCents: 0, declarees: 0 },
      { cle: "2026-07", libelle: "juil.", verseCents: 0, declarees: 0 },
      { cle: "2026-08", libelle: "août", verseCents: 0, declarees: 0 },
      { cle: "2026-09", libelle: "sept.", verseCents: 0, declarees: 0 },
      { cle: "2026-10", libelle: "oct.", verseCents: 0, declarees: 0 },
      { cle: "2026-11", libelle: "nov.", verseCents: 0, declarees: 0 },
    ],
    entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
    parType: [],
    verseCentsPeriode: h.verseCentsPeriode,
    maxVerseCents: h.verseCentsPeriode,
    maxDeclarees: 0,
    tronque: false,
    vide: true,
  })),
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./DepotPiece", () => ({
  DepotPiece: (p: { type: string }) => <i data-piece={p.type} />,
}));
vi.mock("./DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("./ContratLisible", () => ({ ContratLisible: () => null }));

import Page from "./page";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) }));

beforeEach(() => {
  vi.clearAllMocks();
  h.virements = [];
  h.declarations = [];
  h.rendezVous = null;
  h.verseCentsPeriode = 0;
  h.dossier = {
    id: ID,
    prenom: "Marie",
    nom: "Dupont",
    restreint: false,
    statut: "signe",
    aContratSigne: true,
    pieces: [],
  };
  h.encart = { ...EN_COURS };
  h.annonce = { ...A_VENIR };
  // Interrupteur des challenges de l'espace allumé : les deux lectures ont lieu.
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
});

const NOM_LONG = "Société d'Exploitation des Établissements Martin et Fils";

describe("D2 — mode restreint d'un contrat résilié", () => {
  it("ne propose que l'attestation de vigilance, pas le justificatif d'immatriculation", async () => {
    h.dossier = { ...h.dossier, statut: "resilie", restreint: true };
    const html = await rendre();
    expect(html).toContain('data-piece="vigilance"');
    expect(html).not.toContain('data-piece="immatriculation"');
  });

  it("lot 2-F2 : le lien vers ses pièces, au résilié et nouvel espace allumé seulement", async () => {
    h.dossier = { ...h.dossier, statut: "resilie", restreint: true };
    const lien = "Voir mes commissions, factures et relevés";
    expect(await rendre()).not.toContain(lien);
    vi.stubEnv("APPORTEUR_ESPACE_V10_ENABLED", "true");
    expect(await rendre()).toContain(lien);
    h.dossier = { ...h.dossier, statut: "signe", restreint: true };
    expect(await rendre()).not.toContain(lien);
    vi.unstubAllEnvs();
  });

  it("contre-témoin : retiré du réseau (dossier signé), les deux pièces restent proposées", async () => {
    h.dossier = { ...h.dossier, statut: "signe", restreint: true };
    const html = await rendre();
    expect(html).toContain('data-piece="vigilance"');
    expect(html).toContain('data-piece="immatriculation"');
  });
});

describe("D4 — nom d'entreprise long sur téléphone", () => {
  it("l'accueil : la ligne de déclaration peut rétrécir et le nom se replie", async () => {
    h.declarations = [
      { id: "d1", denomination: NOM_LONG, etat: "reservee", recueAt: new Date("2026-11-02") },
    ];
    const html = await rendre();
    const li = html.split("<li").find((x) => x.includes("Martin et Fils")) ?? "";
    expect(li).toMatch(/^[^>]*class="[^"]*\bmin-w-0\b/);
    expect(li).not.toMatch(/truncate[^>]*>[^<]*Martin et Fils/);
  });
});
