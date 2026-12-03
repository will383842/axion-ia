/**
 * @vitest-environment node
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  revalidatePath: vi.fn(),
  tm: { findUnique: vi.fn(), updateMany: vi.fn() },
  ev: { create: vi.fn() },
  ap: { findUnique: vi.fn() },
  envoyer: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/lib/pii-crypto", () => ({
  decryptPii: (v: string | null) => (typeof v === "string" ? v.replace(/^enc:/, "") : v),
}));
vi.mock("@/server/equipe/photo-collaborateur", () => ({ retirerPhotoCollaborateur: vi.fn() }));
vi.mock("@/features/apporteurs-reseau/envois", () => ({ envoyerPhotoARefaire: m.envoyer }));
vi.mock("@/lib/prisma", () => {
  const prisma = {
    teamMember: m.tm,
    teamMemberEvent: m.ev,
    apporteurReseau: m.ap,
    $transaction: async (cb: (tx: unknown) => unknown) => cb(prisma),
  };
  return { prisma };
});

import { photoARefaire, validerPhoto } from "../photo-apporteur";

const ID = "11111111-1111-4111-8111-111111111111";
const APPORTEUR = "22222222-2222-4222-8222-222222222222";

const fiche = (over: Record<string, unknown> = {}) => ({
  id: ID,
  slug: "claire-69",
  status: "a_valider",
  firstName: "Claire",
  photoKind: "reelle",
  photoUrl256: "/api/equipe/photo/" + "a".repeat(32) + "/256",
  photoEtat: "a_valider",
  apporteurReseauId: APPORTEUR,
  erasureRequestedAt: null,
  ...over,
});

beforeEach(() => {
  vi.resetAllMocks();
  m.auth.mockResolvedValue({ user: { id: "admin-1", role: "admin" } });
  m.tm.findUnique.mockResolvedValue(fiche());
  m.tm.updateMany.mockResolvedValue({ count: 1 });
  m.ev.create.mockResolvedValue({});
  m.ap.findUnique.mockResolvedValue({ email: "enc:claire@exemple.test" });
  m.envoyer.mockResolvedValue("envoye");
});

describe("rôle administrateur revérifié avant toute lecture", () => {
  for (const [nom, appel] of [
    ["valider", () => validerPhoto(ID)],
    ["refuser", () => photoARefaire(ID, "nette")],
  ] as const) {
    it(`${nom} : refusé sans session, pour un éditeur et pour un secrétaire`, async () => {
      for (const session of [
        null,
        { user: { id: "u", role: "editor" } },
        { user: { id: "u", role: "secretaire" } },
      ]) {
        m.auth.mockResolvedValue(session);
        expect((await appel()).ok).toBe(false);
      }
      expect(m.tm.findUnique).not.toHaveBeenCalled();
      expect(m.tm.updateMany).not.toHaveBeenCalled();
      expect(m.envoyer).not.toHaveBeenCalled();
    });
  }
});

describe("seule une fiche d'apporteur avec une vraie photo passe par ici", () => {
  it.each([
    ["non liée à un apporteur", { apporteurReseauId: null }],
    ["sans photo réelle", { photoKind: "avatar", photoUrl256: null }],
    ["effacement demandé", { erasureRequestedAt: new Date() }],
  ])("refuse une fiche %s", async (_n, over) => {
    m.tm.findUnique.mockResolvedValue(fiche(over));
    expect((await validerPhoto(ID)).ok).toBe(false);
    expect((await photoARefaire(ID, "nette")).ok).toBe(false);
    expect(m.tm.updateMany).not.toHaveBeenCalled();
  });
  it("refuse un identifiant qui n'est pas un UUID, sans lire la base", async () => {
    expect((await validerPhoto("1; DROP")).ok).toBe(false);
    expect(m.tm.findUnique).not.toHaveBeenCalled();
  });
});

describe("Photo validée", () => {
  it("pose la date et l'administrateur, sans donnée personnelle dans le journal", async () => {
    const r = await validerPhoto(ID);
    expect(r.ok).toBe(true);
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data.photoEtat).toBe("validee");
    expect(data.photoValideeAt).toBeInstanceOf(Date);
    expect(data.photoValideeParAdminId).toBe("admin-1");
    expect(m.ev.create.mock.calls[0]![0].data).toEqual({
      memberId: ID,
      action: "photo_validee",
      actor: "admin-1",
    });
  });
  it("la photo a changé entre-temps : rien n'est validé", async () => {
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await validerPhoto(ID)).ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
  });
});

describe("Photo à refaire", () => {
  it("refuse un motif hors de la liste fermée, sans rien écrire", async () => {
    for (const motif of ["", "n'importe quoi", undefined, 3]) {
      expect((await photoARefaire(ID, motif)).ok).toBe(false);
    }
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("garde la fiche et les fichiers, journalise le motif et écrit à l'apporteur avec la phrase du motif", async () => {
    const r = await photoARefaire(ID, "sans_lunettes_de_soleil");
    expect(r).toEqual({ ok: true, courriel: "envoye" });
    const data = m.tm.updateMany.mock.calls[0]![0].data;
    expect(data).toEqual({
      photoEtat: "a_refaire",
      photoRefusMotif: "sans_lunettes_de_soleil",
      photoValideeAt: null,
      photoValideeParAdminId: null,
    });
    // ni fichiers ni consentement touchés
    expect(data).not.toHaveProperty("photoConsentAt");
    expect(data).not.toHaveProperty("photoConsentVersion");
    expect(data).not.toHaveProperty("photoStoragePath");
    expect(data).not.toHaveProperty("photoUrl256");
    expect(m.tm.updateMany.mock.calls[0]![0].where).toEqual({
      id: ID,
      photoUrl256: fiche().photoUrl256,
      erasureRequestedAt: null,
    });
    expect(m.tm.updateMany).toHaveBeenCalledTimes(1);
    const ev = m.ev.create.mock.calls[0]![0].data;
    expect(ev.action).toBe("photo_a_refaire");
    expect(ev.details).toEqual({ motif: "sans_lunettes_de_soleil" });
    const envoi = m.envoyer.mock.calls[0]![0];
    expect(envoi.apporteurId).toBe(APPORTEUR);
    expect(envoi.destinataire).toBe("claire@exemple.test");
    expect(envoi.prenom).toBe("Claire");
    expect(envoi.motif).toContain("lunettes de soleil");
    // aucune donnée personnelle dans le journal de la fiche
    expect(JSON.stringify(ev)).not.toContain("exemple.test");
  });

  it("le motif « autre » donne une phrase générique", async () => {
    await photoARefaire(ID, "autre");
    expect(m.envoyer.mock.calls[0]![0].motif).toBe("La photo ne convient pas pour la page.");
  });

  it("e-mail non parti : la photo reste retirée et l'écran le dit", async () => {
    m.envoyer.mockResolvedValue("indisponible");
    expect(await photoARefaire(ID, "de_face")).toEqual({ ok: true, courriel: "non-envoye" });
    m.envoyer.mockRejectedValue(new Error("file coupée"));
    expect(await photoARefaire(ID, "nette")).toEqual({ ok: true, courriel: "non-envoye" });
  });

  it("photo remplacée entre-temps : rien n'est écrit, aucun e-mail", async () => {
    m.tm.updateMany.mockResolvedValue({ count: 0 });
    expect((await photoARefaire(ID, "nette")).ok).toBe(false);
    expect(m.ev.create).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });

  it("fiche publiée : refusée avec un message clair, rien n'est écrit", async () => {
    m.tm.findUnique.mockResolvedValue(fiche({ status: "publie" }));
    const r = await photoARefaire(ID, "nette");
    expect(r.ok).toBe(false);
    expect(r).toEqual({ ok: false, erreur: "Fiche publiée : dépubliez-la d'abord." });
    expect(m.tm.updateMany).not.toHaveBeenCalled();
    expect(m.envoyer).not.toHaveBeenCalled();
  });
});
