// LOT 0-D : Ma page web, outils, documents, aide et grille des commissions, interrupteur V10 éteint.
// Montants de la grille INVENTÉS : on fige la page, pas le barème.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  v2: false,
  vue: {} as Record<string, unknown>,
  avenant: null as Record<string, unknown> | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/lib/site-url", async (orig) => ({
  ...(await orig<typeof import("@/lib/site-url")>()),
  SITE_URL: "https://exemple.test",
}));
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
vi.mock("@/lib/r2-storage", () => ({
  // Stockage « configuré » pour le seul cas de l'avenant accepté : ses liens de PDF sont alors figés.
  isR2Configured: () => h.avenant !== null,
  getSignedUrlR2: async (cle: string) => `https://exemple.test/${cle}`,
}));
vi.mock("@/features/apporteurs-reseau/documents-prives", async (orig) => ({
  ...(await orig<typeof import("@/features/apporteurs-reseau/documents-prives")>()),
  lireLivret: async () => Buffer.from("%PDF"),
}));
vi.mock("@/features/apporteurs-reseau/avenant/depot", () => ({
  avenantActif: async () => h.avenant,
  avenantsAcceptes: async () => (h.avenant ? [h.avenant] : []),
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
vi.mock("@/server/equipe/demandes/acces-collaborateur", () => ({
  accesDemandesContactAllume: async () => true,
  lireAccesDemandesContact: async () => ({
    demandes: [
      {
        recueLe: "2027-01-05T10:00:00.000Z",
        avecCoordonnees: true,
        masquee: false,
        entreprise: "Atelier inventé",
        contact: "Personne Fictive",
        telephone: "0600000000",
        email: "contact@exemple.test",
        ville: "Ville inventée",
        message: "Message inventé",
      },
      { recueLe: "2027-01-06T10:00:00.000Z", avecCoordonnees: true, masquee: true },
    ],
  }),
}));
vi.mock("../../ma-page/demandes-contact/actions", () => ({
  demanderEffacementDemandesContactAction: vi.fn(),
}));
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
import DemandesContactPage from "../../ma-page/demandes-contact/page";
import MaPage from "../../ma-page/page";
import OutilsPage from "../../outils/page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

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

exigerCompares(afterAll, [
  "ma-page-vide",
  "ma-page-en-ligne",
  "ma-page-indisponible",
  "ma-page-v2-vide",
  "outils-sans-page",
  "outils-avec-page",
  "documents",
  "documents-avenant-accepte",
  "aide",
  "grille",
  "demandes-contact",
]);

const AVENANT_ENREGISTRE = {
  id: "a1",
  numero: 2,
  statut: "enregistre",
  versionDepart: "2.8",
  versionCible: "2.11",
  accepteAt: new Date("2027-01-08T10:00:00Z"),
  enregistreAt: new Date("2027-01-10T10:00:00Z"),
  pdfCle: "avenant-invente.pdf",
  texteContratSha256: "3".repeat(64),
  preuve: { texteRempliSha256: "4".repeat(64) },
};

beforeEach(() => {
  poserDecor();
  h.v2 = false;
  h.vue = VUE;
  h.avenant = null;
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
  it("documents avec un avenant accepté puis enregistré", async () => {
    h.avenant = AVENANT_ENREGISTRE;
    const page = html(await DocumentsPage({ params: PARAMS() }));
    expect(page).toContain("Preuve d&#x27;acceptation");
    expect(page).toContain("Votre contrat en vigueur est la version 2.11");
    figer("documents-avenant-accepte", page);
  });
  it("aide", async () => {
    const page = await AidePage({ params: PARAMS(), searchParams: Promise.resolve({}) });
    figer("aide", html(page));
  });
  it("demandes de contact", async () => {
    const page = await DemandesContactPage({ params: PARAMS(), searchParams: Promise.resolve({}) });
    figer("demandes-contact", html(page));
  });
  it("grille des commissions", async () => {
    const page = html(await GrillePage({ params: PARAMS() }));
    expect(page).toContain("Produit inventé");
    figer("grille", page);
  });
});
