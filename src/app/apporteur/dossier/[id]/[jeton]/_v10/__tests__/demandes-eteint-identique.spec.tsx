// LOT 0-D : « Demandes reçues », interrupteur V10 éteint : vide, ancien régime, appel, offre de priorité.
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ demandes: [] as DemandeEspace[], garde: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => DOSSIER_SIGNE,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/server/equipe/demandes/messages-gestes-appel", () => ({
  messagesAppelAllumes: async () => true,
}));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ rappelGardeActif: async () => false }));
vi.mock("../../demandes/lecture", () => ({
  fenetreRappelAllumee: async () => true,
  lireDemandesPourEspace: async () => h.demandes,
}));
vi.mock("../../demandes/garde-lecture", () => ({
  gardeAllumee: async () => h.garde,
  avecGardes: async (d: unknown[]) => d,
  existeDemandeAppel: async () => false,
  rappelAppelAllume: async () => true,
}));
vi.mock("../../avenant-appel/EncartAvenantAppel", () => ({
  lireEtatEncartAvenantAppel: async () => null,
  EncartAvenantAppel: () => null,
}));
vi.mock("../../demandes/appel/appel-actions", () => ({
  prendreAppel: vi.fn(),
  noterEssaiAppel: vi.fn(),
  noterContactAppel: vi.fn(),
  demanderMessageAppel: vi.fn(),
}));
vi.mock("../../demandes/actions", () => ({
  formulaireRappelPersonne: vi.fn(),
  formulaireEssaiPersonne: vi.fn(),
}));
vi.mock("../../demandes/garde-actions", () => ({
  formulaireGarde: vi.fn(),
  formulaireRappelGarde: vi.fn(),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: vi.fn() }));

import { construireAppel } from "../../demandes/appel/construire-appel";
import type { DemandeEspace } from "../../demandes/types";
import DemandesPage from "../../demandes/page";
import { DOSSIER_SIGNE, exigerCompares, figer, PARAMS, poserDecor } from "./figer";

const base = () =>
  ({
    id: "11111111-1111-4111-8111-111111111111",
    creeAt: new Date("2027-01-12T08:00:00Z"),
    avecCoordonnees: true,
    ligne: {
      informe: "avec_coordonnees",
      creeAt: new Date("2027-01-12T08:00:00Z"),
      transmiseAt: new Date("2027-01-12T08:00:00Z"),
      fenetreRappelFinAt: new Date("2027-01-12T12:00:00Z"),
      rappelPersonneAt: null,
      repriseAt: null,
      repriseMotif: null,
      rappelAxionAt: null,
      rappelAxionIssue: null,
      relance1At: null,
      relance2At: null,
      relancesMotif: null,
      calendlyEventId: null,
      issue: "en_cours",
    },
    emailNonRemis: false,
    entreprise: "Entreprise Fictive",
    contactNom: "Personne Fictive",
    telephone: "0100000000",
    email: null,
    ville: "Ville Fictive",
    message: "Message inventé.",
    rappelSouhaite: false,
  }) satisfies DemandeEspace;

const appel = () =>
  construireAppel(
    {
      regime: "appel_v4",
      appelEtat: "option",
      appelPrisAt: null,
      appelJusquAt: new Date("2027-01-12T17:00:00Z"),
      appelProlongations: null,
      appelContactId: null,
      repriseAt: null,
      test: false,
      coordonnees: {
        entreprise: null,
        contact: null,
        telephone: null,
        email: null,
        ville: null,
        message: null,
      },
      faits: null,
    },
    new Date(),
  );

const rendre = async () => renderToStaticMarkup(await DemandesPage({ params: PARAMS() }));

beforeEach(() => {
  poserDecor();
  h.demandes = [];
  h.garde = false;
});

exigerCompares(afterAll, [
  "demandes-vide",
  "demandes-ancien-regime",
  "demandes-appel",
  "demandes-offre",
]);

describe("Demandes reçues, V10 éteint", () => {
  it("vide", async () => {
    figer("demandes-vide", await rendre());
  });
  it("ancien régime", async () => {
    h.demandes = [base()];
    figer("demandes-ancien-regime", await rendre());
  });
  it("appel", async () => {
    h.demandes = [{ ...base(), appel: appel() ?? undefined }];
    figer("demandes-appel", await rendre());
  });
  it("offre de priorité", async () => {
    h.garde = true;
    h.demandes = [
      {
        ...base(),
        ligne: { ...base().ligne, regime: "garde_v3", fenetreRappelFinAt: null },
        entreprise: null,
        contactNom: null,
        telephone: null,
        ville: null,
        message: null,
        regimeOffre: true,
        garde: {
          id: "11111111-1111-4111-8111-111111111111",
          majAt: new Date("2027-01-12T08:00:00Z"),
          regime: "garde_v3",
          gardeJusquAt: new Date("2027-01-13T09:00:00Z"),
          promesseClientAt: new Date("2027-01-12T08:00:00Z"),
          rappelPersonneAt: null,
          rappelPersonneIssue: null,
          repriseAt: null,
          repriseMotif: null,
          presentationId: null,
          siren: null,
        },
      } satisfies DemandeEspace,
    ];
    const html = await rendre();
    expect(html).toContain("Une entreprise");
    figer("demandes-offre", html);
  });
});
