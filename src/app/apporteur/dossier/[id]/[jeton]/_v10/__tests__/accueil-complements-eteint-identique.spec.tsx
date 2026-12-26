// LOT 0-D : compléments de l'accueil, V10 éteint : encart d'appel, accord « sur le site », page provisoire,
// changement d'e-mail, challenge. Les références d'avant (`accueil-avant-ds3.html`) ne sont pas touchées.
// Chaque cas est figé avec le menu simplifié et avec l'ancien accueil. Données inventées.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  appel: false,
  surLeSite: false,
  provisoire: false,
  email: null as unknown,
  challenge: null as unknown,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({
  prisma: { apporteurAvenant: { findFirst: async () => null } },
}));
vi.mock("@/lib/redis", () => ({ redis: {} }));
vi.mock("@/features/apporteurs-reseau/donnees", () => ({
  lireDossierParLien: async () => DOSSIER_SIGNE,
  etatLienDossier: async () => "ok",
  vigilanceDemandeeA: async () => false,
}));
vi.mock("@/features/apporteurs-reseau/resiliation", () => ({
  lireResiliationEnCours: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/declaration-entreprise", () => ({
  lireDeclarationsDe: async () => [],
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => false,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => true,
}));
vi.mock("@/features/apporteurs-reseau/challenge-donnees", () => ({
  lireEncartChallenge: async () => h.challenge,
  lireAnnonceChallenge: async () => null,
}));
vi.mock("@/features/apporteurs-reseau/page-equipe-lecture", () => ({
  pageEquipeDemandable: async () => true,
}));
vi.mock("@/features/apporteurs-reseau/page-provisoire-espace", () => ({
  pageProvisoireEnLigne: async () => h.provisoire,
  surLeSiteProposable: async () => h.surLeSite,
}));
vi.mock("@/features/apporteurs-reseau/changement-iban-espace-lecture", () => ({
  lireSectionCompte: async () => ({ fin4: null, demandeId: null, etat: { etat: "absente" } }),
}));
vi.mock("@/features/apporteurs-reseau/pour-demarrer/etat", () => ({
  lirePourDemarrer: async () => null,
}));
vi.mock("../../demandes/lecture", () => ({ lireAccueilDemandes: async () => null }));
vi.mock("../../demandes/lecture-accueil-appel", () => ({
  lireAccueilAppel: async () => ({ attendUnGeste: h.appel, rubrique: h.appel }),
}));
vi.mock("../../avenant-appel/EncartAvenantAppel", async (orig) => ({
  ...(await orig<typeof import("../../avenant-appel/EncartAvenantAppel")>()),
  lireEtatEncartAvenantAppel: async () => (h.appel ? "attend" : null),
}));
vi.mock("../../changement-email-lecture", () => ({ lireVueEmail: async () => h.email }));
vi.mock("../../actions-email", () => ({
  demanderChangementEmailAction: vi.fn(),
  annulerChangementEmailAction: vi.fn(),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));
vi.mock("../../DepotPiece", () => ({ DepotPiece: () => <div id="depot" /> }));
vi.mock("../../MonCompteBancaire", () => ({ MonCompteBancaire: () => <div id="compte" /> }));

import Page from "../../page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

const CAS = [
  ["encart-appel", () => (h.appel = true), "avenant-appel"],
  ["sur-le-site", () => (h.surLeSite = true), 'data-encart="sur-le-site"'],
  ["page-provisoire", () => (h.provisoire = true), "Retirer ma page"],
  [
    "changement-email",
    () => (h.email = { adresseMasquee: "c•••@exemple.test", enAttente: null }),
    'id="email"',
  ],
  [
    "challenge",
    () =>
      (h.challenge = {
        id: "22222222-2222-4222-8222-222222222222",
        titre: "Challenge inventé",
        produit: "journee-ia",
        seuil: 2,
        primeHtCents: 100,
        debutLe: "2027-01-01",
        finLe: "2027-01-31",
        paiementJusquAu: "2027-03-31",
        affiche: null,
      }),
    "Challenge inventé",
  ],
] as const;

exigerCompares(afterAll, [
  "accueil-encart-appel-simple",
  "accueil-encart-appel-ancien",
  "accueil-sur-le-site-simple",
  "accueil-sur-le-site-ancien",
  "accueil-page-provisoire-simple",
  "accueil-page-provisoire-ancien",
  "accueil-changement-email-simple",
  "accueil-changement-email-ancien",
  "accueil-challenge-simple",
  "accueil-challenge-ancien",
]);

beforeEach(() => {
  poserDecor();
  Object.assign(h, {
    appel: false,
    surLeSite: false,
    provisoire: false,
    email: null,
    challenge: null,
  });
});

describe.each(["menu simplifié", "ancien accueil"])("accueil, V10 éteint, %s", (menu) => {
  const simple = menu === "menu simplifié";
  it.each(CAS)("%s", async (nom, poser, preuve) => {
    vi.stubEnv("APPORTEUR_SUPPORTS_FICHES_ENABLED", String(simple));
    poser();
    const html = renderToStaticMarkup(await Page({ params: PARAMS() }));
    expect(html).toContain(preuve);
    figer(`accueil-${nom}-${simple ? "simple" : "ancien"}`, html);
  });
});
