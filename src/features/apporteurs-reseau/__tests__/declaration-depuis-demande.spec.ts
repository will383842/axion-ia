// [E9c] Déclaration pré-remplie depuis une demande venue d'une page : appartenance de `demandeId`,
// SIRET identique, date du contact jamais pré-remplie, lien demande ↔ présentation posé.
import { beforeEach, describe, expect, it, vi } from "vitest";

// Lot L4 : le blocage de déclaration (régime garde) est testé dans garde-argent-*.spec.ts ; ici, aucun blocage.
vi.mock("../blocage-declaration", () => ({
  blocageCouvrantCommande: async () => null,
  messageSiBloque: async () => null,
}));
vi.mock("../etablissement-presentation", async (orig) => {
  const vrai = await orig<typeof import("../etablissement-presentation")>();
  return {
    ...vrai,
    lireEtablissements: async (ids: readonly string[]) =>
      new Map(ids.map((id) => [id, vrai.AVANT_2_6] as const)),
  };
});
vi.mock("server-only", () => ({}));
const findUniqueApporteur = vi.fn();
const findManyPresentation = vi.fn();
const findFirstDemande = vi.fn();
const findManyDemande = vi.fn();
const updateManyDemande = vi.fn();
const createEvent = vi.fn();
const creerPresentation = vi.fn();

vi.mock("../occupation", () => ({ priseEnChargeSocieteOccupe: vi.fn(async () => false) }));
vi.mock("../file-attente", () => ({
  consommerSiRedeclaration: vi.fn(async () => false),
  lireIdsEnAttente: vi.fn(async () => new Set()),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    apporteurReseau: { findUnique: (...a: unknown[]) => findUniqueApporteur(...a) },
    presentationEntreprise: { findMany: (...a: unknown[]) => findManyPresentation(...a) },
    teamMemberDemande: {
      findFirst: (...a: unknown[]) => findFirstDemande(...a),
      findMany: (...a: unknown[]) => findManyDemande(...a),
      updateMany: (...a: unknown[]) => updateManyDemande(...a),
    },
    teamMemberEvent: { create: (...a: unknown[]) => createEvent(...a) },
  },
}));
vi.mock("../presentations", () => ({
  creerPresentation: (...a: unknown[]) => creerPresentation(...a),
  nomComplet: () => "Éloïse Lefèvre",
  presentationOccupe: (p: { statut: string }) =>
    p.statut === "reservee" || p.statut === "confirmee",
}));
vi.mock("../reservation-presentation", () => ({
  lireReservations: async () => new Map(),
  lireIdsEnGrace: async () => [],
}));
vi.mock("../alerte-telegram", () => ({ alerterEntreprisePresentee: vi.fn(async () => "envoye") }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn(async () => ({})) }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { declarerEntreprise } from "../declaration-entreprise";

const APPORTEUR = "6f1c2a3b-4d5e-4f60-8a7b-9c0d1e2f3a4b";
const AUTRE = "11111111-2222-4333-8444-555555555555";
const DEMANDE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const MEMBRE = "99999999-8888-4777-8666-555555555555";
const SIRET = "73282932000074";
const MAINT = new Date("2026-12-05T10:00:00Z");
const OUVERTE = new Date("2026-12-01T09:00:00Z");
const FIN = new Date("2026-12-10T22:59:59.999Z");
const BONNE = {
  siret: SIRET,
  denomination: "Boulangerie Martin",
  adresseRue: "12 rue des Fleurs",
  adresseCodePostal: "69006",
  adresseVille: "Lyon",
  adresseOrigine: "modifiee",
  personnePrenom: "Claire",
  personneNomFamille: "Durand",
  personneFonction: "Gérante",
  personneEmail: "claire@exemple.fr",
  personneTelephone: "06 12 34 56 78",
  dateContact: "2026-12-03",
};
const LIGNE: {
  id: string;
  memberId: string;
  apporteurId: string;
  siret: string;
  presentationId: string | null;
  transmiseAt: Date | null;
  avenantPageId: string | null;
  fenetreFinAt: Date | null;
  fenetreRetireeAt: Date | null;
  calendlyEventId: string | null;
} = {
  id: DEMANDE,
  memberId: MEMBRE,
  apporteurId: APPORTEUR,
  siret: SIRET,
  presentationId: null,
  transmiseAt: OUVERTE,
  avenantPageId: "bbbbbbbb-cccc-4ddd-8eee-ffffffffffff",
  fenetreFinAt: FIN,
  fenetreRetireeAt: null,
  calendlyEventId: null,
};

/** Simule la base : `findFirst` ne rend la ligne que si le filtre `where` la désigne. */
function baseAvecLigne(ligne: typeof LIGNE | null = LIGNE) {
  findFirstDemande.mockImplementation(async (a: { where: Record<string, unknown> }) => {
    if (!ligne) return null;
    const w = a.where;
    if (w.id !== undefined && w.id !== ligne.id) return null;
    if (w.apporteurId !== undefined && w.apporteurId !== ligne.apporteurId) return null;
    return ligne;
  });
  findManyDemande.mockResolvedValue([]);
}

beforeEach(() => {
  vi.clearAllMocks();
  findUniqueApporteur.mockResolvedValue({ statut: "signe", prenom: "x", nom: "y" });
  findManyPresentation.mockResolvedValue([]);
  creerPresentation.mockResolvedValue({ ok: true, id: "p1" });
  updateManyDemande.mockResolvedValue({ count: 1 });
  createEvent.mockResolvedValue({});
  baseAvecLigne();
});

describe("declarerEntreprise avec demandeId", () => {
  it("demande de CET apporteur, même SIRET : fenêtre passée à creerPresentation, lien posé, événement écrit", async () => {
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r).toEqual({ ok: true });
    const options = creerPresentation.mock.calls[0]![2];
    expect(options.fenetrePage).toEqual({ ouverteAt: OUVERTE, finAt: FIN });
    expect(updateManyDemande).toHaveBeenCalledWith({
      where: { id: DEMANDE, apporteurId: APPORTEUR, presentationId: null },
      data: { presentationId: "p1", declareeAt: MAINT },
    });
    expect(createEvent).toHaveBeenCalledTimes(1);
    expect(createEvent.mock.calls[0]![0].data).toMatchObject({
      memberId: MEMBRE,
      action: "demande.declaree",
    });
  });

  it("`demandeId` d'un AUTRE apporteur : ignoré, déclaration ordinaire, aucun lien", async () => {
    baseAvecLigne({ ...LIGNE, apporteurId: AUTRE });
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r).toEqual({ ok: true });
    expect(creerPresentation.mock.calls[0]![2].fenetrePage).toBeUndefined();
    expect(updateManyDemande).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("SIRET saisi différent de celui de la demande : `demandeId` ignoré", async () => {
    baseAvecLigne({ ...LIGNE, siret: "73282932000082" });
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r).toEqual({ ok: true });
    expect(creerPresentation.mock.calls[0]![2].fenetrePage).toBeUndefined();
    expect(updateManyDemande).not.toHaveBeenCalled();
  });

  it("`demandeId` qui n'est pas un UUID : ignoré sans lecture de la demande par cet identifiant", async () => {
    const r = await declarerEntreprise(
      APPORTEUR,
      { ...BONNE, demandeId: "'; drop table x; --" },
      MAINT,
    );
    expect(r).toEqual({ ok: true });
    expect(
      findFirstDemande.mock.calls.some(
        (c) => (c[0] as { where: { id?: string } }).where.id === "'; drop table x; --",
      ),
    ).toBe(false);
    expect(updateManyDemande).not.toHaveBeenCalled();
  });

  it("demande déjà liée à une présentation : ignorée (pas de second lien)", async () => {
    baseAvecLigne({ ...LIGNE, presentationId: "deja" });
    await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(updateManyDemande).not.toHaveBeenCalled();
  });

  it("demande sans avenant (aucune fenêtre) : lien posé quand même, aucune fenêtre transmise", async () => {
    baseAvecLigne({ ...LIGNE, avenantPageId: null, fenetreFinAt: null });
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r).toEqual({ ok: true });
    expect(creerPresentation.mock.calls[0]![2].fenetrePage).toBeUndefined();
    expect(updateManyDemande).toHaveBeenCalledTimes(1);
    expect(createEvent).toHaveBeenCalledTimes(1);
  });

  it("fenêtre retirée par Will : lien posé, aucune fenêtre", async () => {
    baseAvecLigne({ ...LIGNE, fenetreRetireeAt: new Date("2026-12-02T10:00:00Z") });
    await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(creerPresentation.mock.calls[0]![2].fenetrePage).toBeUndefined();
    expect(updateManyDemande).toHaveBeenCalledTimes(1);
  });

  it("la date du contact n'est jamais reprise de la demande : elle vient de la saisie", async () => {
    await declarerEntreprise(
      APPORTEUR,
      { ...BONNE, demandeId: DEMANDE, dateContact: "2026-12-04" },
      MAINT,
    );
    expect(creerPresentation.mock.calls[0]![0].dateEchange).toBe("2026-12-04");
  });

  it("contact daté de la veille de la transmission : droit commun, aucune fenêtre ET aucun lien (un lien rouvrirait la fenêtre ailleurs)", async () => {
    await declarerEntreprise(
      APPORTEUR,
      { ...BONNE, demandeId: DEMANDE, dateContact: "2026-11-30" },
      MAINT,
    );
    expect(creerPresentation.mock.calls[0]![2].fenetrePage).toBeUndefined();
    expect(updateManyDemande).not.toHaveBeenCalled();
  });

  it("création refusée : aucun lien, aucun événement", async () => {
    creerPresentation.mockResolvedValue({ ok: false, message: "non", etatRegistre: "ouverte" });
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r.ok).toBe(false);
    expect(updateManyDemande).not.toHaveBeenCalled();
    expect(createEvent).not.toHaveBeenCalled();
  });

  it("table des demandes absente (P2021) : déclaration ordinaire, jamais d'échec", async () => {
    findFirstDemande.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    findManyDemande.mockRejectedValue(Object.assign(new Error("x"), { code: "P2021" }));
    const r = await declarerEntreprise(APPORTEUR, { ...BONNE, demandeId: DEMANDE }, MAINT);
    expect(r).toEqual({ ok: true });
    expect(updateManyDemande).not.toHaveBeenCalled();
  });
});
