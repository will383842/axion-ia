// Interrupteurs « fenêtre de rappel » et « garde » ÉTEINTS : la rubrique reste accessible s'il existe une demande appel_v4,
// et reste un 404 neutre sinon. Aucune demande appel : la page est celle d'avant (404 identique).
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
  demandes: [] as unknown[] | null,
  existe: false,
  emailsAppel: false,
  action: (nom: string) =>
    Object.assign(() => undefined, { $$FORM_ACTION: () => ({ action: `/__${nom}` }) }),
}));
vi.mock("@/app/apporteur/dossier/[id]/[jeton]/lire-dossier-ou-accueil", () => ({
  lireDossierOuAccueil: async () => ({
    id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
    statut: "signe",
    prenom: "Camille",
    restreint: false,
  }),
}));
vi.mock("@/features/apporteurs-reseau/design-v10/interrupteur-espace-v10", () => ({
  espaceV10Pour: () => false,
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
  lireDemandesPourEspace: async () => {
    if (h.demandes === null) throw new Error("panne");
    return h.demandes;
  },
}));
vi.mock("../garde-lecture", () => ({
  gardeAllumee: async () => false,
  avecGardes: async (d: unknown[]) => d,
  existeDemandeAppel: async () => h.existe,
  rappelAppelAllume: async () => h.emailsAppel,
}));
vi.mock("../appel/appel-actions", () => ({
  prendreAppel: h.action("prendre"),
  noterEssaiAppel: h.action("essai"),
  noterContactAppel: h.action("contact"),
  demanderMessageAppel: h.action("message"),
}));
vi.mock("../../actions-deconnexion", () => ({
  seDeconnecterAction: h.action("sortie"),
}));
vi.mock("../actions", () => ({
  formulaireRappelPersonne: h.action("r"),
  formulaireEssaiPersonne: h.action("e"),
}));
vi.mock("../garde-actions", () => ({
  formulaireGarde: h.action("g"),
  formulaireRappelGarde: h.action("rg"),
}));

import { construireAppel } from "../appel/construire-appel";
import DemandesPage from "../page";

const NOW = new Date();
const appel = construireAppel(
  {
    regime: "appel_v4",
    appelEtat: "option",
    appelPrisAt: null,
    appelJusquAt: new Date(NOW.getTime() + 8 * 3_600_000),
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
  NOW,
);
const demandeAppel = {
  id: "11111111-1111-4111-8111-111111111111",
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
  appel,
};
const params = Promise.resolve({
  id: "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b",
  jeton: "jeton-de-test",
});
const rendre = async () => renderToStaticMarkup(await DemandesPage({ params }));

beforeEach(() => {
  h.demandes = [];
  h.existe = false;
  h.emailsAppel = false;
});

describe("page « Demandes reçues », interrupteurs éteints", () => {
  it("demande appel_v4 : la rubrique s'ouvre et montre la carte", async () => {
    h.demandes = [demandeAppel];
    h.existe = true;
    const html = await rendre();
    expect(html).toContain(`id="demande-${demandeAppel.id}"`);
    expect(html).toContain("Je prends");
  });
  it("aucune demande de ce régime : 404 neutre, comme avant", async () => {
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
    h.demandes = [{ ...demandeAppel, appel: undefined }];
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });
  it("lecture en panne mais demande appel_v4 existante : état d'erreur, jamais un 404", async () => {
    h.demandes = null;
    h.existe = true;
    expect(await rendre()).toContain("Demandes reçues");
  });
  it("lecture en panne sans demande appel : 404 comme avant", async () => {
    h.demandes = null;
    await expect(rendre()).rejects.toThrow("NEXT_NOT_FOUND");
  });
});

describe("case du rappel pour une demande d'appel", () => {
  const CASE = "Recevoir un rappel une heure avant la fin d";
  it("e-mails de suivi allumés et offre encore ouverte : la case est proposée", async () => {
    h.demandes = [demandeAppel];
    h.emailsAppel = true;
    expect(await rendre()).toContain(CASE);
  });
  it("e-mails de suivi éteints : aucun rappel ne part, pas de case", async () => {
    h.demandes = [demandeAppel];
    expect(await rendre()).not.toContain(CASE);
  });
  it("réception hors service et aucune offre ouverte : aucun rappel ne peut partir, pas de case", async () => {
    h.demandes = [{ ...demandeAppel, appel: { ...appel!, etat: "reprise_equipe" as const } }];
    h.emailsAppel = true;
    expect(await rendre()).not.toContain(CASE);
  });
});

describe("retour de la case de rappel (espace actuel)", () => {
  const CASE = "Recevoir un rappel une heure avant la fin d";
  const rendreAvec = async (geste: string) =>
    renderToStaticMarkup(
      await DemandesPage({ params, searchParams: Promise.resolve({ geste } as never) }),
    );

  it("le message est près de la case, après la liste, et une seule fois", async () => {
    h.demandes = [demandeAppel];
    h.emailsAppel = true;
    const html = await rendreAvec("rappel_enregistre");
    const message = html.indexOf('id="retour-rappel"');
    expect(message).toBeGreaterThan(html.indexOf(`id="demande-${demandeAppel.id}"`));
    expect(html.indexOf(CASE)).toBeGreaterThan(message);
    expect(html.match(/id="retour-rappel"/g)).toHaveLength(1);
  });
  it("lecture des demandes en panne : le message s'affiche quand même", async () => {
    h.demandes = null;
    h.existe = true;
    const html = await rendreAvec("rappel_echec");
    expect(html).toContain('id="retour-rappel"');
  });
});
