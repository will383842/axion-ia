/**
 * @vitest-environment node
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  interrupteur: vi.fn(),
  subs: vi.fn(),
  demandes: vi.fn(),
  membre: vi.fn(),
  majDemande: vi.fn(),
  majEvent: vi.fn(),
  evenement: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: { findMany: h.subs },
    teamMemberDemande: { findMany: h.demandes, updateMany: h.majDemande },
    teamMember: { findUnique: h.membre },
    calendlyEvent: { updateMany: h.majEvent },
    teamMemberEvent: { create: h.evenement },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (v: string | null | undefined) => (v ? `hash:${v.toLowerCase()}` : null),
}));
vi.mock("@/server/equipe/interrupteurs", () => ({
  CLES_EQUIPE: { visioRattachee: "equipe.visio_rattachee" },
  interrupteurEquipeActif: h.interrupteur,
}));

import { rattacherVisioDemandePage } from "../rattachement-demande-page";

const CAPTURE = new Date("2026-12-10T10:00:00Z");
const jours = (n: number) => new Date(CAPTURE.getTime() - n * 86_400_000);
const args = (sur: Record<string, unknown> = {}) => ({
  eventId: "evt-1",
  inviteeEmail: "Paul@Example.invalid",
  utmTerm: null as string | null,
  utmContent: null as string | null,
  startTime: new Date("2026-12-12T09:00:00Z"),
  capturedAt: CAPTURE,
  ...sur,
});

beforeEach(() => {
  vi.clearAllMocks();
  h.interrupteur.mockResolvedValue(true);
  h.subs.mockResolvedValue([{ id: "sub-1", submittedAt: jours(3) }]);
  h.demandes.mockResolvedValue([{ id: "dem-1", submissionId: "sub-1", memberId: "mem-1" }]);
  h.membre.mockResolvedValue({ slug: "marie-lyon", previousSlugs: [] });
  h.majDemande.mockResolvedValue({ count: 1 });
  h.majEvent.mockResolvedValue({ count: 1 });
  h.evenement.mockResolvedValue({});
});

describe("rattacherVisioDemandePage [E8b]", () => {
  it("(1) adresse confirmée + demande de 3 jours → rattachée, lien posé", async () => {
    const r = await rattacherVisioDemandePage(args());
    expect(r).toEqual({ rattachee: true, lienPose: true });
    const q = h.subs.mock.calls[0]![0].where;
    expect(q.contactEmailHash).toBe("hash:paul@example.invalid");
    expect(q.submittedAt.gte).toEqual(jours(30));
    expect(q.submittedAt.lte).toEqual(CAPTURE);
    expect(h.demandes.mock.calls[0]![0].where).toMatchObject({
      submissionId: { in: ["sub-1"] },
      calendlyEventId: null,
    });
    expect(h.majDemande).toHaveBeenCalledWith({
      where: { id: "dem-1", calendlyEventId: null },
      data: { calendlyEventId: "evt-1" },
    });
    expect(h.majEvent).toHaveBeenCalledWith({
      where: { id: "evt-1", linkedSubmissionId: null, linkedJobApplicationId: null },
      data: { linkedSubmissionId: "sub-1" },
    });
    expect(h.evenement.mock.calls[0]![0].data).toMatchObject({
      memberId: "mem-1",
      action: "demande.visio_rattachee",
    });
  });

  it("(2) demande de 31 jours → non : la fenêtre de recherche s'arrête à 30 jours", async () => {
    h.subs.mockResolvedValue([]);
    const r = await rattacherVisioDemandePage(args());
    expect(r).toEqual({ rattachee: false, motif: "aucune_demande" });
    expect(h.subs.mock.calls[0]![0].where.submittedAt.gte).toEqual(jours(30));
    expect(h.majDemande).not.toHaveBeenCalled();
  });

  it("(3) lien déjà posé : la demande est rattachée, le lien n'est pas écrasé", async () => {
    h.majEvent.mockResolvedValue({ count: 0 });
    const r = await rattacherVisioDemandePage(args());
    expect(r).toEqual({ rattachee: true, lienPose: false });
    expect(h.majDemande).toHaveBeenCalledTimes(1);
    expect(h.evenement.mock.calls[0]![0].data.details).toMatchObject({ lienPose: false });
  });

  it("(4) utmTerm d'une AUTRE page → rien, journalisé", async () => {
    const avertir = vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = await rattacherVisioDemandePage(args({ utmTerm: "equipe-paul-nice" }));
    expect(r).toEqual({ rattachee: false, motif: "incoherence" });
    expect(h.majDemande).not.toHaveBeenCalled();
    expect(h.majEvent).not.toHaveBeenCalled();
    expect(avertir).toHaveBeenCalled();
    expect(JSON.stringify(avertir.mock.calls)).not.toContain("example.invalid");
    avertir.mockRestore();
  });

  it("utmTerm de la MÊME page → rattachée ; valeur générique → rattachée", async () => {
    expect(
      (await rattacherVisioDemandePage(args({ utmTerm: "equipe-marie-lyon" }))).rattachee,
    ).toBe(true);
    expect((await rattacherVisioDemandePage(args({ utmTerm: "equipe-hub" }))).rattachee).toBe(true);
  });

  it("utmContent diagnostic:equipe-<autre> → incohérence", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    const r = await rattacherVisioDemandePage(args({ utmContent: "diagnostic:equipe-paul-nice" }));
    expect(r).toEqual({ rattachee: false, motif: "incoherence" });
  });

  it("(5) interrupteur éteint → rien, aucune lecture de la base", async () => {
    h.interrupteur.mockResolvedValue(false);
    expect(await rattacherVisioDemandePage(args())).toEqual({ rattachee: false, motif: "eteint" });
    expect(h.subs).not.toHaveBeenCalled();
  });

  it("(6) adresse absente → rien", async () => {
    for (const inviteeEmail of [null, "", undefined]) {
      expect(await rattacherVisioDemandePage(args({ inviteeEmail }))).toEqual({
        rattachee: false,
        motif: "sans_adresse",
      });
    }
    expect(h.subs).not.toHaveBeenCalled();
  });

  it("la plus récente des demandes libres est choisie", async () => {
    h.subs.mockResolvedValue([
      { id: "sub-2", submittedAt: jours(1) },
      { id: "sub-1", submittedAt: jours(5) },
    ]);
    h.demandes.mockResolvedValue([
      { id: "dem-1", submissionId: "sub-1", memberId: "mem-1" },
      { id: "dem-2", submissionId: "sub-2", memberId: "mem-1" },
    ]);
    await rattacherVisioDemandePage(args());
    expect(h.majDemande.mock.calls[0]![0].where.id).toBe("dem-2");
  });

  it("demande rattachée entre-temps par un autre passage : rien d'écrit de plus", async () => {
    h.majDemande.mockResolvedValue({ count: 0 });
    const r = await rattacherVisioDemandePage(args());
    expect(r).toEqual({ rattachee: false, motif: "deja_rattachee" });
    expect(h.majEvent).not.toHaveBeenCalled();
  });

  it("aucun e-mail : le source n'appelle jamais enqueueEmail", () => {
    const src = readFileSync(join(__dirname, "..", "rattachement-demande-page.ts"), "utf8").replace(
      /\/\*[\s\S]*?\*\/|\/\/.*$/gm,
      "",
    );
    expect(src).not.toMatch(/enqueueEmail|envoyer\(/);
  });
});
