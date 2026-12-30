/**
 * @vitest-environment node
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  auth: vi.fn(),
  review: {
    findUnique: vi.fn(),
    updateMany: vi.fn(),
    update: vi.fn(),
  },
  log: vi.fn(),
  port: { refusAvis: vi.fn() },
  revalTag: vi.fn(),
  enqueue: vi.fn(),
  setting: vi.fn(),
}));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: m.enqueue }));

vi.mock("@/auth", () => ({ auth: m.auth }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: m.revalTag }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/indexnow", () => ({ pingIndexNow: vi.fn() }));
vi.mock("@/server/careers/cv-storage", () => ({ lireCvVerifie: vi.fn(), deleteCv: vi.fn() }));
vi.mock("@/server/reviews/photo-storage", () => ({
  storeReviewPhotoPublic: vi.fn(),
  deleteReviewPhotoPublic: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    customerReview: m.review,
    activityLog: { create: m.log },
    siteSetting: { findUnique: m.setting },
  },
}));
vi.mock("@/lib/pii-crypto", () => ({
  encryptPii: (v: string | null) => v,
  decryptPii: (v: string | null) => v,
  isDecryptedEmailUsable: (v: string | null) => !!v && v.includes("@"),
}));

import {
  archiveReviewAction,
  publishReviewAction,
  rejectReviewAction,
  replyReviewAction,
} from "@/features/admin-reviews/actions";
import { NOTE_PHOTO_ECARTEE } from "@/lib/antispam-formulaires";
import { brancherEnvoiAvis, debrancherEnvoiAvis } from "../envoi-avis";

const EMPTY = { ok: false as const, error: "" };
const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) f.set(k, v);
  return f;
};
const PREMIERE = new Date("2026-11-01T10:00:00Z");
const ligne = (surcharge: Record<string, unknown> = {}) => ({
  id: "r1",
  slug: "s",
  authorFirstName: "Paul",
  authorLastInitial: "M",
  status: "pending",
  rating: 5,
  citySlug: null,
  departmentCode: null,
  regionSlug: null,
  clientSector: null,
  serviceLine: null,
  photoStoragePath: null,
  photoUrl: null,
  premierePublicationAt: null,
  motifRefus: null,
  ...surcharge,
});

beforeEach(() => {
  vi.clearAllMocks();
  process.env.NEXT_PUBLIC_SITE_URL = "https://axion-ia.com";
  m.auth.mockResolvedValue({ user: { id: "u1", email: "w@x.fr", role: "super_admin" } });
  m.review.findUnique.mockResolvedValue(ligne());
  m.review.updateMany.mockResolvedValue({ count: 1 });
  m.review.update.mockResolvedValue({});
  m.log.mockResolvedValue({});
  m.port.refusAvis.mockResolvedValue("mis_en_file");
  brancherEnvoiAvis(m.port);
});

describe("avis reçu sans vérification anti-spam", () => {
  it("refus : aucun e-mail à l'adresse saisie", async () => {
    m.review.findUnique.mockResolvedValue(
      ligne({
        source: "form-non-verifie",
        motifRefus: "hors_sujet",
        contactEmailEnc: "tiers@societe.fr",
      }),
    );
    const r = await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet" }));
    expect(r.ok).toBe(true);
    expect(m.port.refusAvis).not.toHaveBeenCalled();
  });

  it("refus : la note « photo à redemander » est gardée", async () => {
    m.review.findUnique.mockResolvedValue(ligne({ moderationNotes: NOTE_PHOTO_ECARTEE }));
    await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet", notes: "doublon" }));
    const data = m.review.updateMany.mock.calls[0]![0].data;
    expect(data.moderationNotes).toContain(NOTE_PHOTO_ECARTEE);
    expect(data.moderationNotes).toContain("doublon");
  });
});

describe("publication : la date de première publication ne bouge plus", () => {
  it("première publication : posée une fois, publishedAt = maintenant", async () => {
    await publishReviewAction(EMPTY, fd({ id: "r1" }));
    const data = m.review.updateMany.mock.calls[0]![0].data;
    expect(data.premierePublicationAt).toBeInstanceOf(Date);
    expect(data.publishedAt).toBeInstanceOf(Date);
  });

  it("republier : premierePublicationAt conservée à l'identique", async () => {
    m.review.findUnique.mockResolvedValue(
      ligne({ premierePublicationAt: PREMIERE, status: "hidden" }),
    );
    await publishReviewAction(EMPTY, fd({ id: "r1" }));
    expect(m.review.updateMany.mock.calls[0]![0].data.premierePublicationAt).toEqual(PREMIERE);
  });
});

describe("refus avec motif", () => {
  it("sans motif → refusé, rien n'est modifié ni envoyé", async () => {
    const r = await rejectReviewAction(EMPTY, fd({ id: "r1" }));
    expect(r).toEqual({ ok: false, error: "Choisissez le motif du refus." });
    expect(m.review.updateMany).not.toHaveBeenCalled();
    expect(m.port.refusAvis).not.toHaveBeenCalled();
  });

  it("motif hors liste → refusé", async () => {
    const r = await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "parce_que" }));
    expect(r.ok).toBe(false);
    expect(m.review.updateMany).not.toHaveBeenCalled();
  });

  it("refus → 1 job avis-refuse et motif_refus_notifie_at posé", async () => {
    m.review.findUnique
      .mockResolvedValueOnce(ligne()) // avant le refus (note interne)
      .mockResolvedValueOnce(ligne({ status: "rejected", motifRefus: "hors_sujet" })) // après setStatus
      .mockResolvedValueOnce({
        motifRefus: "hors_sujet",
        contactEmailEnc: "paul@societe.fr",
        authorFirstName: "Paul",
      });
    const r = await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet" }));
    expect(r).toEqual({ ok: true });
    expect(m.review.updateMany.mock.calls[0]![0].data).toMatchObject({
      status: "rejected",
      motifRefus: "hors_sujet",
      motifRefusNotifieAt: null,
    });
    expect(m.port.refusAvis).toHaveBeenCalledTimes(1);
    const job = m.port.refusAvis.mock.calls[0]![0];
    expect(job.jobId).toBe("avis-refuse-r1-hors_sujet");
    expect(job.motifLibelle).toMatch(/ne porte pas sur notre prestation/);
    expect(job.lienRedepot).toMatch(/^https?:\/\/[^/]+\/fr\/avis\/deposer$/);
    expect(m.review.update).toHaveBeenCalledWith({
      where: { id: "r1" },
      data: { motifRefusNotifieAt: expect.any(Date) },
    });
  });

  it("interface non branchée : refus acté, aucune preuve d'information", async () => {
    brancherEnvoiAvis({
      refusAvis: async () => "non_branche",
    });
    m.review.findUnique
      .mockResolvedValueOnce(ligne())
      .mockResolvedValueOnce(ligne({ status: "rejected" }))
      .mockResolvedValueOnce({
        motifRefus: "doublon",
        contactEmailEnc: "p@s.fr",
        authorFirstName: "P",
      });
    const r = await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "avis_en_double" }));
    expect(r).toEqual({ ok: true });
    expect(m.review.update).not.toHaveBeenCalled();
  });

  it("SANS branchement (port par défaut, interrupteur éteint) : enqueueEmail n'est jamais appelé", async () => {
    debrancherEnvoiAvis();
    m.enqueue.mockResolvedValue({ enqueued: true });
    for (const reglage of [null, { value: false }]) {
      m.setting.mockResolvedValue(reglage);
      m.review.findUnique
        .mockResolvedValueOnce(ligne())
        .mockResolvedValueOnce(ligne({ status: "rejected" }))
        .mockResolvedValueOnce({
          motifRefus: "hors_sujet",
          contactEmailEnc: "paul@societe.fr",
          authorFirstName: "Paul",
        });
      expect(await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet" }))).toEqual({
        ok: true,
      });
    }
    expect(m.enqueue).not.toHaveBeenCalled();
    expect(m.review.update).not.toHaveBeenCalled();
  });

  it("une panne de l'envoi n'annule pas le refus", async () => {
    m.port.refusAvis.mockRejectedValue(new Error("file en panne"));
    m.review.findUnique.mockResolvedValueOnce(ligne({ status: "rejected" })).mockResolvedValueOnce({
      motifRefus: "hors_sujet",
      contactEmailEnc: "p@s.fr",
      authorFirstName: "P",
    });
    expect(await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet" }))).toEqual({
      ok: true,
    });
  });

  it("sans adresse (avis sans e-mail) → refus acté, aucun envoi", async () => {
    m.review.findUnique.mockResolvedValueOnce(ligne({ status: "rejected" })).mockResolvedValueOnce({
      motifRefus: "hors_sujet",
      contactEmailEnc: null,
      authorFirstName: "P",
    });
    await rejectReviewAction(EMPTY, fd({ id: "r1", motif: "hors_sujet" }));
    expect(m.port.refusAvis).not.toHaveBeenCalled();
  });
});

describe("archivage et droits", () => {
  it("archive : statut archived", async () => {
    const r = await archiveReviewAction(EMPTY, fd({ id: "r1" }));
    expect(r).toEqual({ ok: true });
    expect(m.review.updateMany.mock.calls[0]![0].data.status).toBe("archived");
  });

  it.each([
    ["publier", publishReviewAction],
    ["refuser", rejectReviewAction],
    ["archiver", archiveReviewAction],
    ["répondre", replyReviewAction],
  ])("%s : refusé à un rôle qui n'est pas super_admin", async (_n, action) => {
    m.auth.mockResolvedValue({ user: { id: "u2", email: "e@x.fr", role: "editor" } });
    await expect(action(EMPTY, fd({ id: "r1", motif: "hors_sujet" }))).rejects.toThrow("forbidden");
    expect(m.review.updateMany).not.toHaveBeenCalled();
  });
});
