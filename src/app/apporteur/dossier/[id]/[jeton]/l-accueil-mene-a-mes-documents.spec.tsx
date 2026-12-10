// L'accueil de l'espace d'un apporteur signé : la navigation de l'espace (dont « Documents »)
// et le bouton « Déclarer une entreprise », qui mène à l'ancre du formulaire. Les liens texte
// vers les documents, la grille et les outils ont quitté l'accueil (2026-11-25, F5) : c'est la
// navigation qui les porte désormais.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";

const h = vi.hoisted(() => ({
  virements: [] as Array<{
    numero: string;
    echeanceLe: Date;
    montants: { htCents: number; tvaCents: number | null; ttcCents: number } | null;
  }>,
  declarations: [] as Array<Record<string, unknown>>,
  rendezVous: null as { denomination: string; le: Date } | null,
  verseCentsPeriode: 0,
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
    pieces: [],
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
  lireProchainRendezVous: vi.fn(async () => h.rendezVous),
}));
vi.mock("./actions-deconnexion", () => ({ seDeconnecterAction: async () => {} }));
vi.mock("./DepotPiece", () => ({ DepotPiece: () => null }));
vi.mock("./DossierEnLigne", () => ({ DossierEnLigne: () => null }));
vi.mock("./ContratLisible", () => ({ ContratLisible: () => null }));

import Page from "./page";

const BASE = `/apporteur/dossier/${ID}/jeton-valide`;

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
  h.rendezVous = null;
  h.verseCentsPeriode = 0;
});

describe("accueil de l'espace, contrat signé", () => {
  it("porte la navigation vers mes documents et le bouton de déclaration d'entreprise", async () => {
    const html = await rendre();
    expect(html).toContain(`href="${BASE}/documents"`);
    expect(html).toContain(`href="${BASE}/entreprises#declarer"`);
  });

  it("ne porte plus les liens texte vers les documents, la grille et les outils", async () => {
    const html = await rendre();
    expect(html).not.toContain("Mes documents : contrat");
    expect(html).not.toContain("grille de référence des commissions");
    expect(html).not.toContain("Mes outils de communication");
    expect(html).not.toContain(`${BASE}/outils`);
    expect(html).not.toContain(`${BASE}/commissions`);
  });

  it("garde le téléchargement du contrat signé", async () => {
    expect(await rendre()).toContain(`href="${BASE}/contrat?dl=1"`);
  });
});

describe("vignettes", () => {
  it("les trois libellés, avec un tiret quand il n'y a rien à annoncer", async () => {
    const t = texte(await rendre());
    expect(t).toContain("Prochain virement");
    expect(t).toContain("Entreprises suivies");
    expect(t).toContain("Versé sur 12 mois");
    // « Prochain rendez-vous » est retiré (lot 2) : aucun rendez-vous futur n'était écrit.
    expect(t).not.toContain("Prochain rendez-vous");
    expect(t).toContain("—");
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("annonce le virement dont l'échéance est la plus proche, montant HT et date", async () => {
    h.virements = [
      {
        numero: "AXI-APP-2026-0002",
        echeanceLe: new Date("2026-12-20T00:00:00Z"),
        montants: { htCents: 20_000, tvaCents: null, ttcCents: 20_000 },
      },
      {
        numero: "AXI-APP-2026-0001",
        echeanceLe: new Date("2026-12-05T00:00:00Z"),
        montants: { htCents: 10_000, tvaCents: null, ttcCents: 10_000 },
      },
    ];
    const t = texte(await rendre());
    expect(t).toContain("100,00 € HT");
    expect(t).toContain("5 décembre 2026");
    expect(t).not.toContain("200,00 €");
  });

  it("un montant encore inconnu se dit « En vérification », jamais « 0 € »", async () => {
    h.virements = [
      { numero: "AXI-APP-2026-0003", echeanceLe: new Date("2026-12-05T00:00:00Z"), montants: null },
    ];
    const t = texte(await rendre());
    expect(t).toContain("En vérification");
    expect(t).not.toMatch(/(?<!\d)0,00 €|\b0 €/);
  });

  it("compte les entreprises suivies : tout ce qui n'est pas terminé", async () => {
    h.declarations = [
      { id: "d1", denomination: "Alpha", etat: "a_l_etude" },
      { id: "d2", denomination: "Beta", etat: "reservee" },
      { id: "d3", denomination: "Gamma", etat: "expiree" },
      { id: "d4", denomination: "Delta", etat: "non_disponible" },
    ];
    // La vignette « Entreprises suivies » précède « Versé sur 12 mois » : la valeur est entre les deux.
    expect(texte(await rendre())).toContain("Entreprises suivies 2 Versé sur 12 mois");
  });

  it("annonce le versé sur 12 mois, sans « Prochain rendez-vous » (retiré, lot 2)", async () => {
    h.verseCentsPeriode = 123_456;
    h.rendezVous = { denomination: "Entreprise Fictive", le: new Date("2027-01-14T09:00:00Z") };
    const t = texte(await rendre());
    expect(t).toContain("1 234,56 €");
    expect(t).not.toContain("Entreprise Fictive");
    expect(t).not.toContain("Prochain rendez-vous");
  });
});

describe("dernières nouvelles", () => {
  it("montre les trois premières déclarations, avec leur état, et le lien vers toutes", async () => {
    h.declarations = [
      { id: "d1", denomination: "Alpha", etat: "a_l_etude" },
      { id: "d2", denomination: "Beta", etat: "reservee" },
      { id: "d3", denomination: "Gamma", etat: "confirmee" },
      { id: "d4", denomination: "Delta", etat: "expiree" },
    ];
    const html = await rendre();
    const t = texte(html);
    expect(t).toContain("Dernières nouvelles");
    expect(t).toContain("Alpha");
    expect(t).toContain("À l'étude");
    expect(t).not.toContain("Delta");
    expect(html).toContain(`href="${BASE}/entreprises"`);
    expect(t).toContain("Toutes mes entreprises");
  });

  it("sans déclaration : une phrase, et toujours le lien vers les entreprises", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("Aucune entreprise déclarée pour le moment.");
    expect(html).toContain(`href="${BASE}/entreprises"`);
  });

  it("le mini-graphique des six derniers mois mène aux statistiques", async () => {
    const html = await rendre();
    expect(texte(html)).toContain("Versé ces 6 derniers mois");
    expect(html).toContain(`href="${BASE}/stats"`);
    expect(texte(html)).toContain("Voir mes statistiques");
  });

  it("un seul h1 : celui du cadre", async () => {
    const html = await rendre();
    expect(html.match(/<h1/g)?.length ?? 0).toBe(1);
    expect(texte(html)).toContain("Bonjour Marie");
  });
});
