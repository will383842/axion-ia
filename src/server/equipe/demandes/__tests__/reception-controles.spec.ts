/**
 * @vitest-environment node
 *
 * Réception d'une demande venue de la page d'un collaborateur : deux contrôles valables pour TOUS les régimes (ancien,
 * garde, appel). L'entreprise qui écrit est celle du collaborateur lui-même, ou son dossier n'est plus actif : la demande
 * est enregistrée, reste chez Axion-IA.com, aucune coordonnée n'est transmise, aucune offre n'est posée. Lecture en
 * échec : fermé.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  create: vi.fn(),
  findUnique: vi.fn(),
  evenement: vi.fn(),
  avenant: vi.fn(),
  apporteur: vi.fn(),
  interrupteur: vi.fn(),
  information: vi.fn(),
  opposee: vi.fn(),
  libre: vi.fn(),
  informer: vi.fn(),
  reprise: vi.fn(),
  regime: vi.fn(),
  poser: vi.fn(),
  efface: vi.fn(),
  sollicitable: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    teamMemberDemande: { create: h.create, findUnique: h.findUnique, updateMany: h.efface },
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
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: h.sollicitable,
}));
vi.mock("../reglages", () => ({ lireInformation: h.information }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("../entreprise-libre", () => ({ entrepriseLibre: h.libre }));
vi.mock("../informer", () => ({ informerCollaborateur: h.informer }));
vi.mock("../fenetre", () => ({ reprendreSansFenetre: h.reprise }));
vi.mock("../garde", () => ({ regimeDemande: h.regime, poserGarde: h.poser }));

import { enregistrerDemandePage, type ArgsEnregistrerDemandePage } from "../enregistrer";

const SIRET = "73282932000074";
const SIREN = "732829320";
const args = (sur: Partial<ArgsEnregistrerDemandePage> = {}): ArgsEnregistrerDemandePage => ({
  submissionId: "11111111-1111-4111-8111-111111111111",
  membre: {
    id: "22222222-2222-4222-8222-222222222222",
    slug: "marie-lyon",
    prenom: "Marie",
    apporteurReseauId: "33333333-3333-4333-8333-333333333333",
    publicationConsentVersion: "team-publication-apporteur-v2",
  },
  siret: SIRET,
  rappelSouhaite: true,
  contact: { nom: "Paul Martin", email: "paul@example.invalid", telephone: "0600000000" },
  message: "Bonjour.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  ...sur,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.information.mockResolvedValue({ etat: "active", motif: null, depuisAt: null });
  // Lu deux fois : SIREN du dossier (contrôle) et adresse (opposition). Autre entreprise par défaut.
  h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: "552100554" });
  h.opposee.mockResolvedValue(false);
  h.libre.mockResolvedValue(true);
  h.avenant.mockResolvedValue({ id: "avenant-1" });
  h.create.mockResolvedValue({ id: "demande-1" });
  h.evenement.mockResolvedValue({});
  h.informer.mockResolvedValue({ informe: true, motif: "avec_coordonnees" });
  h.regime.mockResolvedValue(null);
  h.poser.mockResolvedValue({ statut: "hors_regime" });
  h.efface.mockResolvedValue({ count: 1 });
  h.sollicitable.mockResolvedValue(true);
});

/** La demande est écrite, sans régime ni avenant, rien n'est transmis, Axion-IA.com reprend la main. */
async function resteChezAxion(motif: string, a = args()) {
  const r = await enregistrerDemandePage(a);
  expect(r).toEqual({ informe: false, avecCoordonnees: false });
  expect(h.create).toHaveBeenCalledTimes(1);
  const data = h.create.mock.calls[0]![0].data;
  expect(data.informe).toBe(motif);
  expect(data).not.toHaveProperty("regime");
  expect(data).not.toHaveProperty("avenantPageId");
  expect(h.informer).not.toHaveBeenCalled();
  expect(h.poser).not.toHaveBeenCalled();
  expect(h.reprise).toHaveBeenCalledWith(
    { id: "demande-1", memberId: "22222222-2222-4222-8222-222222222222" },
    expect.any(Date),
  );
  // L'événement de réception ne porte que le motif, aucune coordonnée.
  expect(JSON.stringify(h.evenement.mock.calls)).not.toMatch(/Paul|example\.invalid|0600/);
}

describe("réception : entreprise du collaborateur lui-même", () => {
  it("même SIREN : non_envoye_meme_entreprise, aucune coordonnée, aucune offre", async () => {
    h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: SIREN });
    await resteChezAxion("non_envoye_meme_entreprise");
  });

  it("même SIREN sous le régime d'appel : aucune offre non plus", async () => {
    h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: SIREN });
    h.regime.mockResolvedValue("appel_v4");
    await resteChezAxion("non_envoye_meme_entreprise");
    expect(h.regime).not.toHaveBeenCalled();
  });

  it("SIREN du dossier vide : jamais « même entreprise » (deux valeurs vides ne sont pas égales)", async () => {
    h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: null });
    const r = await enregistrerDemandePage(args());
    expect(r.avecCoordonnees).toBe(true);
    expect(h.create.mock.calls[0]![0].data.informe).toBe("avec_coordonnees");
  });

  it("sans SIRET du client : jamais « même entreprise », parcours sans SIRET inchangé", async () => {
    h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: null });
    await enregistrerDemandePage(args({ siret: null }));
    expect(h.create.mock.calls[0]![0].data.informe).toBe("sans_coordonnees_sans_siret");
  });

  it("autre entreprise, dossier actif : parcours habituel (avec coordonnées)", async () => {
    const r = await enregistrerDemandePage(args());
    expect(r).toEqual({ informe: true, avecCoordonnees: true });
    expect(h.informer).toHaveBeenCalledTimes(1);
  });
});

describe("réception : dossier du collaborateur plus actif", () => {
  it("dossier plus actif : non_envoye_dossier_inactif, aucune coordonnée, aucune offre", async () => {
    h.sollicitable.mockResolvedValue(false);
    await resteChezAxion("non_envoye_dossier_inactif");
    expect(h.sollicitable).toHaveBeenCalledWith("33333333-3333-4333-8333-333333333333");
  });

  it("dossier plus actif, sans SIRET, régime d'appel : jamais d'offre", async () => {
    h.sollicitable.mockResolvedValue(false);
    h.regime.mockResolvedValue("appel_v4");
    await resteChezAxion("non_envoye_dossier_inactif", args({ siret: null }));
    expect(h.regime).not.toHaveBeenCalled();
  });

  it("le dossier plus actif l'emporte sur la même entreprise", async () => {
    h.sollicitable.mockResolvedValue(false);
    h.apporteur.mockResolvedValue({ email: "marie@example.invalid", siren: SIREN });
    await resteChezAxion("non_envoye_dossier_inactif");
  });
});

describe("réception : lecture en échec = échec fermé, la demande est enregistrée", () => {
  it("état du dossier illisible : non_envoye_erreur", async () => {
    h.sollicitable.mockRejectedValue(new Error("base"));
    await resteChezAxion("non_envoye_erreur");
  });

  it("SIREN du dossier illisible : non_envoye_erreur", async () => {
    // Seule la lecture du SIREN échoue : l'adresse (opposition) reste lisible.
    h.apporteur.mockImplementation(async (q: { select: Record<string, boolean> }) => {
      if (q.select.siren) throw new Error("base");
      return { email: "marie@example.invalid" };
    });
    await resteChezAxion("non_envoye_erreur");
  });

  it("interrupteur d'information éteint : son motif reste le premier (rien n'est transmis)", async () => {
    h.interrupteur.mockResolvedValue(false);
    h.sollicitable.mockResolvedValue(false);
    await resteChezAxion("non_envoye_interrupteur");
  });
});
