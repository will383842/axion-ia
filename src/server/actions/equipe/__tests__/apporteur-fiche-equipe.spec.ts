// @vitest-environment node
// R3 « Retirer cette photo » (par le circuit) et R4 « relier une fiche équipe à un dossier apporteur » : droits, règles, journal.
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
const m = vi.hoisted(() => ({
  garde: vi.fn(),
  membre: vi.fn(),
  membreMaj: vi.fn(),
  evenement: vi.fn(),
  apporteur: vi.fn(),
  dejaLie: vi.fn(),
  journal: vi.fn(),
  retrait: vi.fn(),
}));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: m.garde }));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ retirerPhotoParLaConsole: m.retrait }));
vi.mock("@/lib/prisma", () => {
  const tx = {
    teamMember: { updateMany: m.membreMaj },
    teamMemberEvent: { create: m.evenement },
    activityLog: { create: m.journal },
  };
  return {
    prisma: {
      teamMember: { findUnique: m.membre, findFirst: m.dejaLie },
      apporteurReseau: { findUnique: m.apporteur },
      $transaction: async (f: (t: typeof tx) => unknown) => f(tx),
    },
  };
});

import { relierFicheEquipeAction, retirerPhotoApporteurAction } from "../apporteur-fiche-equipe";

const ADMIN = "11111111-1111-4111-8111-111111111111";
const APP = "33333333-3333-4333-8333-333333333333";
const MEMBRE = "55555555-5555-4555-8555-555555555555";

beforeEach(() => {
  vi.clearAllMocks();
  m.garde.mockResolvedValue({ userId: ADMIN, role: "admin" });
  m.membreMaj.mockResolvedValue({ count: 1 });
  m.membre.mockResolvedValue({
    id: MEMBRE,
    slug: "awa",
    apporteurReseauId: APP,
    photoKind: "reelle",
    photoUrl256: "/api/equipe/photo/" + "a".repeat(32) + "/256",
    photoEtat: "validee",
    erasureRequestedAt: null,
    category: "apporteur",
  });
  m.apporteur.mockResolvedValue({ id: APP });
  m.dejaLie.mockResolvedValue(null);
});

describe("retirerPhotoApporteurAction", () => {
  beforeEach(() => m.retrait.mockResolvedValue({ ok: true, photoId: "p1", remise: false }));

  it("sans droit administrateur : refus, circuit non appelé", async () => {
    m.garde.mockRejectedValue(new Error("forbidden"));
    const r = await retirerPhotoApporteurAction({ apporteurId: APP, motif: "autre" });
    expect(r.ok).toBe(false);
    expect(m.retrait).not.toHaveBeenCalled();
  });

  it("identifiant invalide, motif absent ou hors liste : refus, circuit non appelé", async () => {
    expect((await retirerPhotoApporteurAction({ apporteurId: "x", motif: "autre" })).ok).toBe(
      false,
    );
    expect((await retirerPhotoApporteurAction({ apporteurId: APP })).ok).toBe(false);
    expect((await retirerPhotoApporteurAction({ apporteurId: APP, motif: "libre" })).ok).toBe(
      false,
    );
    expect(m.retrait).not.toHaveBeenCalled();
  });

  it("passe par le MÊME circuit que l'écran « Photos récentes » (plus d'écriture directe)", async () => {
    const r = await retirerPhotoApporteurAction({ apporteurId: APP, motif: "contenu_inapproprie" });
    expect(r.ok).toBe(true);
    expect(m.retrait).toHaveBeenCalledWith({
      apporteurId: APP,
      motif: "contenu_inapproprie",
      adminUserId: ADMIN,
    });
    // L'ancienne écriture (état « aucune » en gardant l'adresse de la photo) n'existe plus.
    expect(m.membreMaj).not.toHaveBeenCalled();
    expect(m.evenement).not.toHaveBeenCalled();
  });

  it("circuit en échec ou photo déjà retirée : refus clair, sans détail technique", async () => {
    m.retrait.mockResolvedValueOnce({ ok: false, erreur: "x", code: "deja_retiree" });
    expect((await retirerPhotoApporteurAction({ apporteurId: APP, motif: "autre" })).ok).toBe(
      false,
    );
    m.retrait.mockRejectedValueOnce(new Error("boom"));
    const r = await retirerPhotoApporteurAction({ apporteurId: APP, motif: "autre" });
    expect(r).toEqual({ ok: false, erreur: "Le retrait n'a pas pu être enregistré. Réessayez." });
  });
});

describe("relierFicheEquipeAction", () => {
  beforeEach(() => {
    m.membre.mockResolvedValue({
      id: MEMBRE,
      slug: "awa",
      apporteurReseauId: null,
      photoKind: "avatar",
      photoUrl256: null,
      photoEtat: "aucune",
      erasureRequestedAt: null,
    });
  });

  it("sans droit administrateur : refus, aucune lecture", async () => {
    m.garde.mockRejectedValue(new Error("forbidden"));
    expect((await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE })).ok).toBe(false);
    expect(m.membre).not.toHaveBeenCalled();
  });

  it("relie la fiche au dossier et trace au journal", async () => {
    const r = await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE });
    expect(r.ok).toBe(true);
    expect(m.membreMaj.mock.calls[0]![0].where).toMatchObject({
      id: MEMBRE,
      apporteurReseauId: null,
    });
    expect(m.membreMaj.mock.calls[0]![0].data).toMatchObject({ apporteurReseauId: APP });
    expect(m.evenement.mock.calls[0]![0].data).toMatchObject({
      action: "relie_apporteur",
      actor: ADMIN,
    });
    expect(m.journal.mock.calls[0]![0].data).toMatchObject({
      action: "apporteur_reseau.fiche_equipe_reliee",
      targetId: APP,
    });
  });

  it("fiche déjà liée à un autre dossier : refus", async () => {
    m.membre.mockResolvedValue({
      id: MEMBRE,
      slug: "a",
      apporteurReseauId: "autre",
      erasureRequestedAt: null,
    });
    expect((await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE })).ok).toBe(false);
    expect(m.membreMaj).not.toHaveBeenCalled();
  });

  it("dossier qui a déjà une fiche : refus", async () => {
    m.dejaLie.mockResolvedValue({ id: "x" });
    expect((await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE })).ok).toBe(false);
    expect(m.membreMaj).not.toHaveBeenCalled();
  });

  it("dossier inconnu ou effacement en cours : refus", async () => {
    m.apporteur.mockResolvedValue(null);
    expect((await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE })).ok).toBe(false);
    m.apporteur.mockResolvedValue({ id: APP });
    m.membre.mockResolvedValue({
      id: MEMBRE,
      slug: "a",
      apporteurReseauId: null,
      erasureRequestedAt: new Date(),
    });
    expect((await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE })).ok).toBe(false);
  });

  it("une fiche à vraie photo repasse « à valider » : la règle des fiches liées s'applique", async () => {
    m.membre.mockResolvedValue({
      id: MEMBRE,
      slug: "a",
      apporteurReseauId: null,
      erasureRequestedAt: null,
      photoKind: "reelle",
      photoUrl256: "/x",
      photoEtat: "aucune",
    });
    await relierFicheEquipeAction({ apporteurId: APP, membreId: MEMBRE });
    expect(m.membreMaj.mock.calls[0]![0].data).toMatchObject({ photoEtat: "a_valider" });
  });
});
