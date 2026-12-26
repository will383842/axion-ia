// LOT 0-D : Ma page web, outils, documents, aide et grille des commissions, interrupteur V10 éteint.
// Montants de la grille INVENTÉS : on fige la page, pas le barème.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ v2: false, vue: {} as Record<string, unknown> }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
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
  challengesEspaceActifs: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-ma-page-v2", () => ({
  maPageV2Active: async () => h.v2,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  lireVuePageEquipe: async () => h.vue,
  lireVuePageEquipeV2: async () => ({ ...h.vue, brouillon: null }),
  lirePreRemplissageModifier: async () => null,
  lireAccordPage: async () => "f",
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-photo-espace", () => ({
  ficheAUnePhotoUtilisable: () => false,
  reprisePhotoEspaceProposee: async () => false,
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: {},
  interrupteurEquipeActif: async () => false,
}));
vi.mock("@/server/equipe/page-exemple-serveur", () => ({ lecteurPagesExemple: () => ({}) }));
vi.mock("@/lib/equipe/page-exemple", () => ({ lienPageExemple: async () => "/fr/exemple" }));
vi.mock("@/lib/r2-storage", () => ({ isR2Configured: () => false, getSignedUrlR2: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: async () => Buffer.from("%PDF"),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: async () => null,
  avenantsAcceptes: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/demande-aide", () => ({ envoyerDemandeAide: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/grille-reference", () => ({
  DATE_PUBLICATION_GRILLE: "2027-01-01",
  depuisLeDeLaLigne: () => "2027-01-01",
  grilleDeReference: () => [
    {
      cle: "A1.1",
      titre: "Tableau inventé",
      regle: "Règle inventée.",
      colonnes: ["Produit", "Montant"],
      lignes: [{ cellules: ["Produit inventé", "1 €"] }],
    },
  ],
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));
vi.mock("../../ma-page/actions", () => ({ demanderMaPageAction: vi.fn() }));
vi.mock("../../ma-page/actions-v2", () => ({
  annulerRefusAction: vi.fn(),
  refuserMaPageAction: vi.fn(),
  validerApercuAction: vi.fn(),
}));
vi.mock("../../ma-page/FormulaireMaPageV2", () => ({
  FormulaireMaPageV2: () => <div id="formulaire-v2" />,
}));

import AidePage from "../../aide/page";
import GrillePage from "../../commissions/page";
import DocumentsPage from "../../documents/page";
import MaPage from "../../ma-page/page";
import OutilsPage from "../../outils/page";
import { DOSSIER_SIGNE, figer, PARAMS, poserDecor } from "./figer";

const html = renderToStaticMarkup;
const VUE = {
  eligible: true,
  etat: "aucune",
  slug: null,
  aUnePhoto: false,
  motifPhoto: null,
  prenom: "Camille",
};
const EN_LIGNE = { ...VUE, etat: "en_ligne", slug: "camille-fictif" };

beforeEach(() => {
  poserDecor();
  h.v2 = false;
  h.vue = VUE;
});

describe("Ma page web, V10 éteint", () => {
  it.each([
    ["ma-page-vide", VUE, false],
    ["ma-page-en-ligne", EN_LIGNE, false],
    ["ma-page-indisponible", { ...VUE, eligible: false }, false],
    ["ma-page-v2-vide", VUE, true],
  ] as const)("%s", async (nom, vue, v2) => {
    h.vue = vue;
    h.v2 = v2;
    figer(nom, html(await MaPage({ params: PARAMS() })));
  });
});

describe("outils, documents, aide, grille, V10 éteint", () => {
  it("outils sans page web", async () => {
    figer("outils-sans-page", html(await OutilsPage({ params: PARAMS() })));
  });
  it("outils avec page web en ligne", async () => {
    h.vue = EN_LIGNE;
    figer("outils-avec-page", html(await OutilsPage({ params: PARAMS() })));
  });
  it("documents", async () => {
    figer("documents", html(await DocumentsPage({ params: PARAMS() })));
  });
  it("aide", async () => {
    const page = await AidePage({ params: PARAMS(), searchParams: Promise.resolve({}) });
    figer("aide", html(page));
  });
  it("grille des commissions", async () => {
    const page = html(await GrillePage({ params: PARAMS() }));
    expect(page).toContain("Produit inventé");
    figer("grille", page);
  });
});
