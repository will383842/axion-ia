// @vitest-environment node
// R3 « Retirer la photo » (lot 6-C4 : un seul geste) et R4 « relier une fiche équipe à un dossier apporteur » : droits, règles, journal.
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
  retirer: vi.fn(),
  role: "admin",
}));
vi.mock("@/server/equipe/photo-auto/circuit", () => ({ retirerPhotoParLaConsole: m.retirer }));
vi.mock("@/server/actions/qualiopi/_guards", async () => {
  const { peutEngager } = await import("@/server/auth/habilitations");
  return {
    requireHabilitation: async (acte: Parameters<typeof peutEngager>[1]) => {
      if (!peutEngager(m.role as Parameters<typeof peutEngager>[0], acte)) {
        throw new Error("forbidden");
      }
      return { userId: "11111111-1111-4111-8111-111111111111", role: m.role };
    },
  };
});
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
  m.role = "admin";
  m.retirer.mockResolvedValue({ ok: true, photoId: "p" });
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

describe("retirerPhotoApporteurAction : le même geste que « Photos des apporteurs »", () => {
  const demande = { apporteurId: APP, motif: "pas_la_personne", photoVue: "0123456789abcdef" };

  it("sans le droit « retirer une photo » : refus, rien d'appelé", async () => {
    for (const role of ["redacteur", "lecteur", "secretariat", "responsable_qualite"]) {
      m.role = role;
      expect((await retirerPhotoApporteurAction(demande)).ok, role).toBe(false);
    }
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("identifiant, motif ou photo vue absents : refus, rien d'appelé", async () => {
    for (const mauvais of [
      { ...demande, apporteurId: "x" },
      { ...demande, motif: "" },
      { ...demande, motif: "parce que" },
      { ...demande, photoVue: "" },
    ]) {
      expect((await retirerPhotoApporteurAction(mauvais)).ok).toBe(false);
    }
    expect(m.retirer).not.toHaveBeenCalled();
  });

  it("passe par le circuit avec le motif, et n'écrit rien à côté", async () => {
    expect(await retirerPhotoApporteurAction(demande)).toEqual({ ok: true });
    expect(m.retirer).toHaveBeenCalledWith({ ...demande, adminUserId: ADMIN });
    expect(m.membreMaj).not.toHaveBeenCalled();
    expect(m.evenement).not.toHaveBeenCalled();
    expect(m.journal).not.toHaveBeenCalled();
  });

  it("le refus du circuit est dit tel quel, et une panne n'est jamais un succès", async () => {
    m.retirer.mockResolvedValue({ ok: false, erreur: "La photo a changé." });
    expect(await retirerPhotoApporteurAction(demande)).toEqual({
      ok: false,
      erreur: "La photo a changé.",
    });
    m.retirer.mockRejectedValue(new Error("base"));
    expect((await retirerPhotoApporteurAction(demande)).ok).toBe(false);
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
