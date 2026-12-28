// L'accueil de l'espace d'un apporteur signé porte l'encart du challenge EN COURS et, dès le 20,
// l'annonce du challenge du MOIS SUIVANT : deux sections distinctes, et l'annonce vient APRÈS
// l'encart — elle s'AJOUTE à lui, elle ne le remplace jamais. Le montage reprend celui de
// `l-accueil-mene-a-mes-documents.spec.tsx`. Données FICTIVES.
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
  gele: false,
  pieces: [] as Array<{ type: string; statut: string; motif: string | null; nomFichier: string }>,
  compte: "absente" as "absente" | "normal",
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: vi.fn(async () => ({
    fin4: "1234",
    demandeId: null,
    etat: { etat: h.compte },
  })),
}));
vi.mock("./MonCompteBancaire", () => ({ MonCompteBancaire: () => <p>Mon compte bancaire</p> }));
vi.mock("@/features/apporteurs-reseau/virement-compte", () => ({
  gelDe: vi.fn(async () => (h.gele ? { id: "d1" } : null)),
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
  lireDossierParLien: vi.fn(async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    prenom: "Marie",
    nom: "Dupont",
    restreint: false,
    statut: "signe",
    aContratSigne: true,
    pieces: h.pieces,
  })),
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
vi.mock("./DepotPiece", () => ({ DepotPiece: () => null }));
vi.mock("./DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("./ContratLisible", () => ({ ContratLisible: () => null }));

import Page from "./page";

const rendre = async (): Promise<string> =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: ID, jeton: "jeton-valide" }) }));

/** Le texte visible, sans balises ni entités. */
const texte = (x: string) =>
  x
    .replace(/<[^>]+>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/\s+/g, " ");

beforeEach(() => {
  vi.clearAllMocks();
  h.virements = [];
  h.declarations = [];
  h.gele = false;
  h.pieces = [];
  h.compte = "absente";
  h.rendezVous = null;
  h.verseCentsPeriode = 0;
  h.encart = { ...EN_COURS };
  h.annonce = { ...A_VENIR };
  // Interrupteur des challenges de l'espace allumé : les deux lectures ont lieu.
  process.env.APPORTEUR_CHALLENGES_ESPACE_ENABLED = "true";
});

describe("accueil : l'encart du challenge et l'annonce du mois suivant", () => {
  it("les deux sections, l'encart AVANT l'annonce", async () => {
    const html = await rendre();
    const t = texte(html);
    // Les deux sections sont là, chacune avec son titre propre.
    expect(html).toContain('id="titre-challenge"');
    expect(html).toContain('id="titre-annonce-challenge"');
    expect(t).toContain("Challenge de novembre");
    expect(t).toContain("À venir : Challenge de décembre");
    // L'annonce s'AJOUTE à l'encart : elle vient APRÈS lui dans le document.
    expect(html.indexOf('id="titre-challenge"')).toBeLessThan(
      html.indexOf('id="titre-annonce-challenge"'),
    );
  });

  it("sans annonce publiée : l'encart seul, aucune section « À venir »", async () => {
    h.annonce = null;
    const html = await rendre();
    expect(html).toContain('id="titre-challenge"');
    expect(html).not.toContain('id="titre-annonce-challenge"');
    expect(texte(html)).not.toContain("À venir");
  });
});

describe("accueil : virements gelés par un changement de compte", () => {
  it("aucune date de virement annoncée", async () => {
    h.virements = [
      {
        numero: "X",
        echeanceLe: new Date("2027-01-15T12:00:00Z"),
        montants: { htCents: 100_000, tvaCents: null, ttcCents: 100_000 },
      },
    ];
    h.gele = true;
    const t = texte(await rendre());
    expect(t).not.toContain("15 janvier 2027");
  });
});

describe("accueil : gel sans virement, et RIB refusé (fiches éteintes)", () => {
  it("aucun virement prévu : pas de « vos virements sont en attente »", async () => {
    h.gele = true;
    const t = texte(await rendre());
    expect(t).not.toContain("en attente pendant le changement de compte");
    expect(t).not.toContain("En attente du changement de compte");
  });

  it("le lien « RIB à remplacer » a une cible sur la page", async () => {
    h.compte = "normal";
    h.pieces = [
      { type: "rib", statut: "a_retransmettre", motif: "illisible", nomFichier: "r.pdf" },
    ];
    const html = await rendre();
    expect(html).toContain('href="#compte"');
    expect(html).toContain('id="compte"');
  });
});
