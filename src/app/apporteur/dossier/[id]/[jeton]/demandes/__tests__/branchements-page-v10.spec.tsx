// Lot 2-B : la PAGE « Demandes reçues » branche la case de rappel et l'encart d'avenant sur la vue V10.
// Offre de priorité et fenêtre de rappel éteintes. Données FICTIVES.
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: () => {} }),
  useParams: () => ({}),
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
const h = vi.hoisted(() => ({
  demandes: [] as unknown[],
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
  dossier: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  v10: true,
  rappelAppel: false,
  avenant: null as "attend" | "accepte" | null,
}));
vi.mock("../../avenant-appel/EncartAvenantAppel", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../avenant-appel/EncartAvenantAppel")>()),
  lireEtatEncartAvenantAppel: async () => h.avenant,
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    id: h.dossier,
    statut: "signe",
    prenom: "Camille",
    restreint: false,
  }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => h.v10,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-mes-commissions", () => ({
  mesCommissionsActive: () => true,
}));
vi.mock("@/features/apporteurs-reseau/interrupteur-challenges-espace", () => ({
  challengesEspaceActifs: () => false,
}));
vi.mock("@/server/equipe/demandes/rappel-garde", () => ({ rappelGardeActif: async () => false }));
vi.mock("../lecture", () => ({
  fenetreRappelAllumee: async () => false,
  lireDemandesPourEspace: async () => h.demandes,
}));
vi.mock("../garde-lecture", () => ({
  gardeAllumee: async () => false,
  avecGardes: async (d: unknown[]) => d,
  existeDemandeAppel: async () => true,
  rappelAppelAllume: async () => h.rappelAppel,
}));
vi.mock("../appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({ seDeconnecterAction: h.action("sortie") }));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));

import DemandesPage from "../page";

const NOW = new Date();
const demande = {
  id: "11111111-2222-4333-8444-555555555555",
  creeAt: NOW,
  avecCoordonnees: true,
  ligne: { informe: "avec_coordonnees", creeAt: NOW, regime: "appel_v4" },
  emailNonRemis: false,
  entreprise: null,
  contactNom: null,
  telephone: null,
  email: null,
  ville: null,
  message: null,
  rappelSouhaite: false,
  appel: {
    etat: "offre",
    test: false,
    rappelSouhaite: false,
    fin: new Date(NOW.getTime() + 3_600_000),
    finInitiale: null,
    prolongations: 0,
    faits: { secteur: null, effectif: null, departement: null, besoin: null },
    coordonnees: null,
    messageClientAt: null,
    rendezVousAt: null,
    contact: null,
  },
};

const rendrePage = async () =>
  renderToStaticMarkup(
    await DemandesPage({ params: Promise.resolve({ id: h.dossier, jeton: "j" }) }),
  );
const CASE = 'action="/__rg"';

describe("page « Demandes reçues », nouvel espace : branchements", () => {
  beforeEach(() => {
    h.demandes = [demande];
    h.rappelAppel = false;
    h.avenant = null;
  });

  it("offre d'appel ouverte et rappel d'appel allumé : la case de rappel est là", async () => {
    expect(await rendrePage()).not.toContain(CASE);
    h.rappelAppel = true;
    const html = await rendrePage();
    expect(html).toContain("data-entetes-demandes");
    expect(html).toContain(CASE);
  });

  it("avenant « option d'appel » proposé : le lien vers l'écran, en 18 px au minimum", async () => {
    expect(await rendrePage()).not.toContain("/avenant-appel");
    h.avenant = "attend";
    const html = await rendrePage();
    expect(html).toContain(`href="/apporteur/dossier/${h.dossier}/j/avenant-appel"`);
    const encart = /<section[^>]*data-encart-avenant-appel[\s\S]*?<\/section>/.exec(html)?.[0];
    expect(encart).toContain("text-[18px]");
    expect(encart).not.toContain("text-[16px]");
  });
});
