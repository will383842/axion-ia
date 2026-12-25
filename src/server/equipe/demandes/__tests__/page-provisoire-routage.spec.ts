/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { decisionInformation, type EntreeDecision } from "../decision";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  evenement: vi.fn(),
  avenant: vi.fn(),
  apporteur: vi.fn(),
  interrupteur: vi.fn(),
  information: vi.fn(),
  opposee: vi.fn(),
  libre: vi.fn(),
  informer: vi.fn(),
  reprise: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { create: h.create, findUnique: vi.fn() },
    teamMemberEvent: { create: h.evenement },
    teamPageAvenant: { findFirst: h.avenant },
    apporteurReseau: { findUnique: h.apporteur },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { informerCollaborateur: "equipe.informer_collaborateur" },
  interrupteurEquipeActif: h.interrupteur,
}));
// Dossier actif par défaut : les contrôles de réception sont couverts par `reception-controles.spec.ts`.
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));
vi.mock("../reglages", () => ({ lireInformation: h.information }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("../entreprise-libre", () => ({ entrepriseLibre: h.libre }));
vi.mock("../informer", () => ({ informerCollaborateur: h.informer }));
vi.mock("../fenetre", () => ({ reprendreSansFenetre: h.reprise }));

import { enregistrerDemandePage, type ArgsEnregistrerDemandePage } from "../enregistrer";

const BASE: EntreeDecision = {
  interrupteurInformer: true,
  reglage: "active",
  accordV2: true,
  opposeCollaborateur: false,
  siret: "73282932000074",
  entrepriseLibre: true,
};

describe("décision : page provisoire (D7, D18)", () => {
  it("une page provisoire ne transmet jamais, même entreprise libre, SIRET connu, accord v2 donné", () => {
    expect(decisionInformation({ ...BASE, pageProvisoire: true })).toEqual({
      motif: "non_envoye_page_provisoire",
      avecCoordonnees: false,
    });
  });
  it("le motif est testé JUSTE APRÈS l'interrupteur : interrupteur éteint garde son motif", () => {
    expect(
      decisionInformation({ ...BASE, interrupteurInformer: false, pageProvisoire: true }).motif,
    ).toBe("non_envoye_interrupteur");
  });
  it("il passe avant la pause, l'accord manquant, l'opposition et l'absence de SIRET", () => {
    const d = decisionInformation({
      ...BASE,
      pageProvisoire: true,
      reglage: "pause",
      accordV2: false,
      opposeCollaborateur: true,
      siret: null,
    });
    expect(d.motif).toBe("non_envoye_page_provisoire");
  });
  it("page définitive (ou drapeau absent) : circuit normal inchangé", () => {
    expect(decisionInformation(BASE).motif).toBe("avec_coordonnees");
    expect(decisionInformation({ ...BASE, pageProvisoire: false }).motif).toBe("avec_coordonnees");
  });
});

const args = (provisoire: boolean): ArgsEnregistrerDemandePage => ({
  submissionId: "11111111-1111-4111-8111-111111111111",
  membre: {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "marie-isere",
    prenom: "Marie",
    apporteurReseauId: "33333333-3333-4333-8333-333333333333",
    publicationConsentVersion: provisoire ? null : "team-publication-apporteur-v2",
    ...(provisoire ? { provisoire: true } : {}),
  },
  siret: "73282932000074",
  rappelSouhaite: true,
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour, une question.",
  ville: "Lyon",
  entreprise: "Martin SARL",
});

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.information.mockResolvedValue({ etat: "active", motif: null, depuisAt: null });
  h.apporteur.mockResolvedValue({ email: "marie@example.invalid" });
  h.opposee.mockResolvedValue(false);
  h.libre.mockResolvedValue(true);
  h.avenant.mockResolvedValue({ id: "avenant-1" });
  h.create.mockResolvedValue({ id: "demande-1", transmiseAt: null });
  h.evenement.mockResolvedValue({});
  h.informer.mockResolvedValue({ informe: true, motif: "avec_coordonnees" });
});

describe("enregistrerDemandePage : page provisoire", () => {
  it("demande reçue AVANT la bascule : motif écrit, rien transmis, Axion-IA.com a la main", async () => {
    const r = await enregistrerDemandePage(args(true));
    expect(r).toEqual({ informe: false, avecCoordonnees: false });
    expect(h.create.mock.calls[0]![0].data.informe).toBe("non_envoye_page_provisoire");
    expect(h.create.mock.calls[0]![0].data).not.toHaveProperty("avenantPageId");
    expect(h.informer).not.toHaveBeenCalled();
    expect(h.reprise).toHaveBeenCalledTimes(1);
  });

  it("demande reçue APRÈS la bascule (page définitive) : circuit normal, coordonnées transmises", async () => {
    const r = await enregistrerDemandePage(args(false));
    expect(r).toEqual({ informe: true, avecCoordonnees: true });
    expect(h.create.mock.calls[0]![0].data.informe).toBe("avec_coordonnees");
    expect(h.informer).toHaveBeenCalledTimes(1);
  });
});
