/**
 * @vitest-environment node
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
// Dossier actif par défaut : les contrôles de réception sont couverts par `reception-controles.spec.ts`.
vi.mock("@/server/reviews/collaborateur-actif", () => ({
  collaborateurSollicitable: async () => true,
}));
vi.mock("../reglages", () => ({ lireInformation: h.information }));
vi.mock("@/server/email/opposition", () => ({ estOpposee: h.opposee }));
vi.mock("../entreprise-libre", () => ({ entrepriseLibre: h.libre }));
vi.mock("../informer", () => ({ informerCollaborateur: h.informer }));
vi.mock("../fenetre", () => ({ reprendreSansFenetre: h.reprise }));
vi.mock("../garde", () => ({ regimeDemande: h.regime, poserGarde: h.poser }));

import { enregistrerDemandePage, type ArgsEnregistrerDemandePage } from "../enregistrer";

const SIRET = "73282932000074";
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
  message: "Bonjour, une question confidentielle.",
  ville: "Lyon",
  entreprise: "Martin SARL",
  ...sur,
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
  h.regime.mockResolvedValue(false);
  h.poser.mockResolvedValue({ statut: "hors_regime" });
  h.efface.mockResolvedValue({ count: 1 });
});

describe("enregistrerDemandePage [E2]", () => {
  it("crée une ligne : motif, SIREN, avenant ; fenetreFinAt jamais posé ; informe vaut true quand l'e-mail est en file [E4b]", async () => {
    const r = await enregistrerDemandePage(args());
    expect(r).toEqual({ informe: true, avecCoordonnees: true });
    expect(h.create).toHaveBeenCalledTimes(1);
    const data = h.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      submissionId: "11111111-1111-4111-8111-111111111111",
      memberId: "22222222-2222-4222-8222-222222222222",
      apporteurId: "33333333-3333-4333-8333-333333333333",
      siret: SIRET,
      siren: "732829320",
      rappelSouhaite: true,
      informe: "avec_coordonnees",
      avenantPageId: "avenant-1",
    });
    expect(data).not.toHaveProperty("fenetreFinAt");
    expect(data).not.toHaveProperty("transmiseAt");
  });

  it("l'avenant lu est celui de la page (demandes-page-v1), jamais l'avenant de l'option d'appel", async () => {
    await enregistrerDemandePage(args());
    expect(h.avenant).toHaveBeenCalledTimes(1);
    expect(h.avenant.mock.calls[0]![0].where).toEqual({
      apporteurId: "33333333-3333-4333-8333-333333333333",
      version: "demandes-page-v1",
      statut: "accepte",
    });
  });

  // Verdict n° 3 (C3) : une demande qui suit le régime naît AVEC son régime, même si la pose de l'offre échoue ensuite.
  it("C3 : sous régime, le régime est écrit à la création ; hors régime, jamais", async () => {
    h.regime.mockResolvedValue(true);
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[0]![0].data).toMatchObject({ regime: "garde_v3" });
    h.create.mockClear();
    h.regime.mockResolvedValue(false);
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[0]![0].data).not.toHaveProperty("regime");
  });

  it("point 1 : lecture du régime en erreur = échec FERMÉ : régime écrit, e-mail sans coordonnées (non_ecrit)", async () => {
    h.regime.mockRejectedValue(new Error("avenant illisible"));
    h.poser.mockResolvedValue({ statut: "non_ecrit" });
    await enregistrerDemandePage(args());
    expect(h.create).toHaveBeenCalledTimes(1);
    // Le régime est posé : la lecture de l'espace masque (`coordonneesMasquees`) et `passerOrphelines` reprend la ligne.
    expect(h.create.mock.calls[0]![0].data).toMatchObject({ regime: "garde_v3" });
    expect(h.informer.mock.calls[0]![3]).toEqual({ statut: "non_ecrit" });
    expect(h.efface).not.toHaveBeenCalled();
  });

  it("point 2 : régime écrit puis « hors_regime » : le régime est effacé ; sinon il reste", async () => {
    h.regime.mockResolvedValue(true);
    h.poser.mockResolvedValue({ statut: "hors_regime" });
    await enregistrerDemandePage(args());
    expect(h.efface).toHaveBeenCalledWith({
      where: { id: "demande-1", regime: "garde_v3", gardeJusquAt: null, repriseAt: null },
      data: { regime: null },
    });
    expect(h.informer.mock.calls[0]![3]).toEqual({ statut: "hors_regime" });
    h.efface.mockClear();
    h.poser.mockResolvedValue({ statut: "prise_en_charge" });
    await enregistrerDemandePage(args({ submissionId: "11111111-1111-4111-8111-111111111112" }));
    expect(h.efface).not.toHaveBeenCalled();
  });

  it("point 2 : effacement raté = échec fermé (non_ecrit), jamais d'e-mail avec fenêtre", async () => {
    h.regime.mockResolvedValue(true);
    h.poser.mockResolvedValue({ statut: "hors_regime" });
    h.efface.mockRejectedValue(new Error("base"));
    await enregistrerDemandePage(args());
    expect(h.informer.mock.calls[0]![3]).toEqual({ statut: "non_ecrit" });
  });

  it("l'événement « demande.recue » ne porte aucun nom, adresse ni message", async () => {
    await enregistrerDemandePage(args());
    const ev = h.evenement.mock.calls[0]![0].data;
    expect(ev).toEqual({
      memberId: "22222222-2222-4222-8222-222222222222",
      action: "demande.recue",
      actor: "systeme",
      details: { demandeId: "demande-1", informe: "avec_coordonnees" },
    });
    const brut = JSON.stringify(ev);
    for (const secret of ["Paul", "Martin", "example.invalid", "confidentielle", "0600000000"]) {
      expect(brut).not.toContain(secret);
    }
  });

  it("deuxième appel pour la même demande : P2002 absorbé, aucune seconde ligne", async () => {
    h.create.mockRejectedValueOnce({ code: "P2002" });
    h.findUnique.mockResolvedValue({ transmiseAt: null, informe: "avec_coordonnees" });
    expect(await enregistrerDemandePage(args())).toEqual({
      informe: false,
      avecCoordonnees: true,
    });
    expect(h.findUnique).toHaveBeenCalledWith({
      where: { submissionId: "11111111-1111-4111-8111-111111111111" },
      select: {
        id: true,
        memberId: true,
        apporteurId: true,
        transmiseAt: true,
        informe: true,
        avenantPageId: true,
        regime: true,
        gardeJusquAt: true,
        promesseClientAt: true,
        repriseAt: true,
      },
    });
    expect(h.evenement).not.toHaveBeenCalled();
  });

  it("après P2002, une ligne informable jamais transmise : l'information repart avec le motif écrit", async () => {
    h.create.mockRejectedValueOnce({ code: "P2002" });
    h.findUnique.mockResolvedValue({
      id: "demande-1",
      memberId: args().membre.id,
      apporteurId: args().membre.apporteurReseauId,
      transmiseAt: null,
      informe: "avec_coordonnees",
      avenantPageId: null,
      regime: null,
      gardeJusquAt: null,
      promesseClientAt: null,
      repriseAt: null,
    });
    expect(await enregistrerDemandePage(args())).toEqual({ informe: true, avecCoordonnees: true });
    expect(h.informer).toHaveBeenCalledTimes(1);
    expect(h.informer.mock.calls[0]![0]).toMatchObject({
      id: "demande-1",
      informe: "avec_coordonnees",
    });
  });

  it("après P2002, une ligne déjà transmise rend informe: true", async () => {
    h.create.mockRejectedValueOnce({ code: "P2002" });
    h.findUnique.mockResolvedValue({
      transmiseAt: new Date(),
      informe: "sans_coordonnees_deja_suivie",
    });
    expect(await enregistrerDemandePage(args())).toEqual({
      informe: true,
      avecCoordonnees: false,
    });
  });

  it("une autre erreur d'écriture remonte", async () => {
    h.create.mockRejectedValueOnce(new Error("base"));
    await expect(enregistrerDemandePage(args())).rejects.toThrow("base");
  });

  it("contrôle de l'entreprise impossible : sans coordonnées, aucun avenant lié", async () => {
    h.libre.mockResolvedValue(null);
    await enregistrerDemandePage(args());
    const data = h.create.mock.calls[0]![0].data;
    expect(data.informe).toBe("sans_coordonnees_deja_suivie");
    expect(data).not.toHaveProperty("avenantPageId");
    expect(h.avenant).not.toHaveBeenCalled();
  });

  it("sans SIRET : aucun contrôle d'entreprise, ligne sans siret ni siren", async () => {
    await enregistrerDemandePage(args({ siret: null }));
    expect(h.libre).not.toHaveBeenCalled();
    const data = h.create.mock.calls[0]![0].data;
    expect(data).toMatchObject({
      informe: "sans_coordonnees_sans_siret",
      siret: null,
      siren: null,
    });
  });

  it("accord v1 : non envoyé (accord manquant)", async () => {
    await enregistrerDemandePage(
      args({
        membre: { ...args().membre, publicationConsentVersion: "team-publication-apporteur-v1" },
      }),
    );
    expect(h.create.mock.calls[0]![0].data.informe).toBe("non_envoye_accord_manquant");
  });

  it("pause : non envoyé (pause) ; interrupteur éteint : non envoyé (interrupteur)", async () => {
    h.information.mockResolvedValue({ etat: "pause", motif: "fin_de_contrat", depuisAt: null });
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[0]![0].data.informe).toBe("non_envoye_pause");
    h.interrupteur.mockResolvedValue(false);
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[1]![0].data.informe).toBe("non_envoye_interrupteur");
  });

  it("opposition, adresse illisible ou dossier absent : non envoyé (opposition)", async () => {
    h.opposee.mockResolvedValue(true);
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[0]![0].data.informe).toBe("non_envoye_opposition");
    h.opposee.mockResolvedValue(false);
    h.apporteur.mockResolvedValue(null);
    await enregistrerDemandePage(args());
    expect(h.create.mock.calls[1]![0].data.informe).toBe("non_envoye_opposition");
    await enregistrerDemandePage(args({ membre: { ...args().membre, apporteurReseauId: null } }));
    expect(h.create.mock.calls[2]![0].data.informe).toBe("non_envoye_opposition");
  });

  it("table de l'avenant absente : la demande est quand même écrite, sans avenant", async () => {
    h.avenant.mockRejectedValue({ code: "P2021" });
    await enregistrerDemandePage(args());
    const data = h.create.mock.calls[0]![0].data;
    expect(data.informe).toBe("avec_coordonnees");
    expect(data).not.toHaveProperty("avenantPageId");
  });

  it("l'adresse testée pour l'opposition est celle du dossier du collaborateur", async () => {
    await enregistrerDemandePage(args());
    expect(h.opposee).toHaveBeenCalledWith("marie@example.invalid");
    expect(h.apporteur).toHaveBeenCalledWith({
      where: { id: "33333333-3333-4333-8333-333333333333" },
      select: { email: true },
    });
  });

  it("[E4b] appelle informerCollaborateur avec la demande et les données, après l'écriture", async () => {
    const maintenant = new Date("2026-12-05T13:10:00Z");
    await enregistrerDemandePage(args(), maintenant);
    expect(h.informer).toHaveBeenCalledTimes(1);
    const [demande, donnees] = h.informer.mock.calls[0]!;
    expect(demande).toMatchObject({
      id: "demande-1",
      memberId: "22222222-2222-4222-8222-222222222222",
      apporteurId: "33333333-3333-4333-8333-333333333333",
      siret: SIRET,
      informe: "avec_coordonnees",
      avenantPageId: "avenant-1",
    });
    expect(donnees).toMatchObject({
      message: "Bonjour, une question confidentielle.",
      entreprise: "Martin SARL",
      ville: "Lyon",
      rappelSouhaite: true,
      recueAt: maintenant,
    });
  });

  it("[E4b] motif « non envoyé » : informerCollaborateur n'est pas appelé, informe false", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await enregistrerDemandePage(args())).toEqual({
      informe: false,
      avecCoordonnees: false,
    });
    expect(h.informer).not.toHaveBeenCalled();
  });

  it("[E4b] e-mail non mis en file : informe false ; une erreur de l'envoi ne fait pas échouer la demande", async () => {
    h.informer.mockResolvedValueOnce({ informe: false, motif: "non_envoye_erreur" });
    expect(await enregistrerDemandePage(args())).toEqual({ informe: false, avecCoordonnees: true });
    h.informer.mockRejectedValueOnce(new Error("file"));
    expect(await enregistrerDemandePage(args())).toEqual({ informe: false, avecCoordonnees: true });
  });

  it("[DEM-1f] motif « non envoyé » : Axion-IA.com reprend la main à la réception", async () => {
    h.interrupteur.mockResolvedValue(false);
    const maintenant = new Date("2026-12-05T13:10:00Z");
    await enregistrerDemandePage(args(), maintenant);
    expect(h.reprise).toHaveBeenCalledTimes(1);
    expect(h.reprise).toHaveBeenCalledWith(
      { id: "demande-1", memberId: "22222222-2222-4222-8222-222222222222" },
      maintenant,
    );
  });

  it("[DEM-1f] information partie : la reprise est l'affaire d'informerCollaborateur, pas d'ici", async () => {
    await enregistrerDemandePage(args());
    expect(h.reprise).not.toHaveBeenCalled();
  });

  it("[DEM-1f] informerCollaborateur qui lève : reprise sans fenêtre, demande conservée", async () => {
    h.informer.mockRejectedValueOnce(new Error("file"));
    expect(await enregistrerDemandePage(args())).toEqual({ informe: false, avecCoordonnees: true });
    expect(h.reprise).toHaveBeenCalledTimes(1);
  });

  it("[E4b] deuxième appel (P2002) : aucun second envoi", async () => {
    h.create.mockRejectedValueOnce({ code: "P2002" });
    h.findUnique.mockResolvedValue({ transmiseAt: null });
    await enregistrerDemandePage(args());
    expect(h.informer).not.toHaveBeenCalled();
  });
});
