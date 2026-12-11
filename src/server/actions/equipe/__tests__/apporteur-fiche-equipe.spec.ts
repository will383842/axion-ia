// @vitest-environment node
// R3 « Retirer la photo » et R4 « relier une fiche équipe à un dossier apporteur » : droits, règles, journal.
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
}));
vi.mock("@/server/equipe-garde", () => ({ exigerAdministrateur: m.garde }));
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
  it("sans droit administrateur : refus, aucune lecture", async () => {
    m.garde.mockRejectedValue(new Error("forbidden"));
    const r = await retirerPhotoApporteurAction({ apporteurId: APP });
    expect(r.ok).toBe(false);
    expect(m.membre).not.toHaveBeenCalled();
  });

  it("identifiant invalide : refus", async () => {
    expect((await retirerPhotoApporteurAction({ apporteurId: "x" })).ok).toBe(false);
    expect(m.membre).not.toHaveBeenCalled();
  });

  it("retire de l'affichage SANS rien supprimer : ni fichier, ni consentement, ni chemin", async () => {
    const r = await retirerPhotoApporteurAction({ apporteurId: APP });
    expect(r.ok).toBe(true);
    const data = m.membreMaj.mock.calls[0]![0].data as Record<string, unknown>;
    expect(data).toEqual({
      photoEtat: "aucune",
      photoValideeAt: null,
      photoValideeParAdminId: null,
    });
    for (const interdit of [
      "photoStoragePath",
      "photoUrl256",
      "photoUrl1024",
      "photoConsentAt",
      "photoKind",
    ]) {
      expect(data).not.toHaveProperty(interdit);
    }
  });

  it("trace : journal d'équipe et journal d'activité, sans donnée personnelle", async () => {
    await retirerPhotoApporteurAction({ apporteurId: APP });
    expect(m.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: MEMBRE,
      action: "photo_masquee",
      actor: ADMIN,
    });
    expect(m.journal.mock.calls[0]![0].data).toMatchObject({
      action: "apporteur_reseau.photo_page_equipe_retiree",
      targetId: APP,
    });
  });

  it("pas de fiche équipe, ou pas de photo : refus clair, rien d'écrit", async () => {
    m.membre.mockResolvedValue(null);
    expect((await retirerPhotoApporteurAction({ apporteurId: APP })).ok).toBe(false);
    m.membre.mockResolvedValue({
      id: MEMBRE,
      slug: "a",
      photoKind: "avatar",
      photoUrl256: null,
      erasureRequestedAt: null,
    });
    expect((await retirerPhotoApporteurAction({ apporteurId: APP })).ok).toBe(false);
    expect(m.membreMaj).not.toHaveBeenCalled();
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
