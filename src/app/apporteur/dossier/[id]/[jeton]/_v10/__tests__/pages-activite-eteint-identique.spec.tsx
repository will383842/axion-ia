// LOT 0-D : factures, statistiques, challenge, photo, photos récentes et kit réseaux, V10 éteint.
// Montants INVENTÉS. « Ma photo » n'existe que dans le nouvel espace : éteint, retour à l'accueil (Q7).
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  vue: null as unknown,
  stats: null as unknown,
  affiche: null as unknown,
  kit: null as unknown,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
  redirect: (vers: string) => {
    throw new Error(`NEXT_REDIRECT ${vers}`);
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => DOSSIER_SIGNE,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/espace-commissions", () => ({
  lireEspaceCommissions: async () => h.vue,
}));
vi.mock("@/features/apporteurs-reseau/releve-mensuel/espace", () => ({
  relevesDeLEspace: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/stats-espace-lecture", () => ({
  lireStatsEspace: async () => h.stats,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: async () => h.affiche,
  lireAnnonceChallenge: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/supports/interrupteur-kit-reseaux", () => ({
  kitReseauxActif: () => true,
}));
vi.mock("@/features/apporteurs-reseau/supports/reseaux", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/supports/reseaux")>()),
  lirePersonneKit: async () => h.kit,
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePageEnLigne: async () => true,
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import ChallengePage from "../../challenge/page";
import FacturesPage from "../../factures/page";
import RecentesPage from "../../photo/recentes/page";
import PhotoPage from "../../photo/page";
import StatsPage from "../../stats/page";
import KitPage from "../../supports/kit-reseaux/page";
import { JEUX, VIDE } from "./commissions-jeux";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

const html = renderToStaticMarkup;
const mois = (cle: string, libelle: string, verseCents: number, declarees: number) => ({
  cle,
  libelle,
  verseCents,
  declarees,
});
const STATS_VIDE = {
  periode: 12,
  mois: [mois("2027-01", "janv.", 0, 0)],
  entonnoir: { declarees: 0, validees: 0, reglees: 0, versees: 0 },
  parType: [],
  verseCentsPeriode: 0,
  maxVerseCents: 0,
  maxDeclarees: 0,
  tronque: false,
  vide: true,
};
const STATS = {
  ...STATS_VIDE,
  mois: [mois("2026-12", "déc.", 100, 1), mois("2027-01", "janv.", 200, 2)],
  entonnoir: { declarees: 3, validees: 2, reglees: 1, versees: 1 },
  verseCentsPeriode: 300,
  maxVerseCents: 200,
  maxDeclarees: 2,
  vide: false,
};
const AFFICHE = {
  id: "22222222-2222-4222-8222-222222222222",
  titre: "Challenge inventé",
  produit: "journee-ia",
  seuil: 2,
  primeHtCents: 100,
  debutLe: "2027-01-01",
  finLe: "2027-01-31",
  paiementJusquAu: "2027-03-31",
  affiche: null,
};

exigerCompares(afterAll, [
  "factures-vide",
  "factures-D-APP-03",
  "factures-D-APP-04",
  "factures-D-APP-05",
  "factures-D-APP-06",
  "factures-D-APP-07",
  "factures-D-APP-08",
  "factures-mixte",
  "stats-vide",
  "stats",
  "challenge-vide",
  "challenge",
  "photo",
  "photo-recentes",
  "kit-indisponible",
  "kit-sans-accord",
  "kit-sans-page",
]);

beforeEach(() => {
  poserDecor();
  h.vue = VIDE;
  h.stats = STATS_VIDE;
  h.affiche = null;
  h.kit = { etat: "indisponible" };
});

describe("factures, V10 éteint", () => {
  it("vide", async () => {
    figer("factures-vide", html(await FacturesPage({ params: PARAMS() })));
  });
  it.each(Object.keys(JEUX))("%s", async (nom) => {
    h.vue = JEUX[nom as keyof typeof JEUX];
    figer(`factures-${nom}`, html(await FacturesPage({ params: PARAMS() })));
  });
});

describe("statistiques et challenge, V10 éteint", () => {
  const stats = async () =>
    html(await StatsPage({ params: PARAMS(), searchParams: Promise.resolve({}) }));
  it("statistiques vides", async () => {
    figer("stats-vide", await stats());
  });
  it("statistiques", async () => {
    h.stats = STATS;
    figer("stats", await stats());
  });
  it("aucun challenge", async () => {
    figer("challenge-vide", html(await ChallengePage({ params: PARAMS() })));
  });
  it("un challenge", async () => {
    h.affiche = AFFICHE;
    const page = html(await ChallengePage({ params: PARAMS() }));
    expect(page).toContain("Challenge inventé");
    figer("challenge", page);
  });
});

describe("photo, V10 éteint", () => {
  it("« Ma photo » : retour à l'accueil du dossier (Q7)", async () => {
    const refus = await PhotoPage({ params: PARAMS() }).catch((e: Error) => e.message);
    expect(refus).toMatch(/^NEXT_REDIRECT \/apporteur\/dossier\/[^/]+\/[^/]+$/);
    figer("photo", "NEXT_REDIRECT accueil du dossier");
  });
  it("« Photos récentes » : retour à l'accueil du dossier (Q7)", async () => {
    const refus = await RecentesPage({ params: PARAMS() }).catch((e: Error) => e.message);
    expect(refus).toMatch(/^NEXT_REDIRECT \/apporteur\/dossier\/[^/]+\/[^/]+$/);
    figer("photo-recentes", "NEXT_REDIRECT accueil du dossier");
  });
});

describe("kit réseaux, V10 éteint", () => {
  const sansPage = {
    etat: "sans-page",
    refusPage: false,
    personne: {
      slug: "",
      nom: "Camille",
      accord: "m",
      palette: "defaut",
      lieu: null,
      lieuCourt: null,
      intitule: null,
      secteurs: [],
      url: "https://axion-ia.com",
      urlCourte: "axion-ia.com",
      jetonPhoto: null,
      sansPage: true,
      metier: null,
      codeDep: null,
      pointVille: null,
    },
  };
  it.each([
    ["kit-indisponible", { etat: "indisponible" }],
    ["kit-sans-accord", { etat: "sans-accord" }],
    ["kit-sans-page", sansPage],
  ] as const)("%s", async (nom, kit) => {
    h.kit = kit;
    figer(nom, html(await KitPage({ params: PARAMS(), searchParams: Promise.resolve({}) })));
  });
});
