import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  findManyEvt: vi.fn(),
  findSub: vi.fn(),
}));
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findMany: m.findManyEvt },
    submission: { findUnique: m.findSub },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null) => (e ? `h:${e.toLowerCase()}` : null),
}));

import { lireRendezVousCalendlyDeLaFiche } from "../rendez-vous-calendly-de-la-fiche";

const MAINTENANT = new Date("2026-12-03T10:00:00Z");
const ligne = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: "scheduled",
  startTime: new Date("2026-12-01T10:00:00Z"),
  eventTypeName: "Échange apporteur d'affaires (15 min)",
  ...over,
});

beforeEach(() => vi.clearAllMocks());

describe("lireRendezVousCalendlyDeLaFiche", () => {
  it("rattaché : liste avec statuts à venir / passé / annulé", async () => {
    m.findManyEvt.mockResolvedValueOnce([
      ligne("a", { startTime: new Date("2026-12-10T10:00:00Z") }),
      ligne("b"),
      ligne("c", { status: "canceled" }),
    ]);
    const r = await lireRendezVousCalendlyDeLaFiche("sub1", MAINTENANT);
    expect(r).toMatchObject({ etat: "rattaches" });
    if (r.etat !== "rattaches") throw new Error();
    expect(r.rendezVous.map((x) => x.statut)).toEqual(["a_venir", "passe", "annule"]);
    expect(m.findManyEvt.mock.calls[0]![0]).toMatchObject({
      where: { linkedSubmissionId: "sub1" },
      take: 10,
    });
  });

  it("aucun rattaché, aucun orphelin", async () => {
    m.findManyEvt.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    m.findSub.mockResolvedValueOnce({ contactEmailHash: "h:a@example.com" });
    expect(await lireRendezVousCalendlyDeLaFiche("sub1", MAINTENANT)).toEqual({
      etat: "aucun",
      nonRattaches: [],
    });
  });

  it("trouvé non rattaché : seule l'empreinte identique est montrée", async () => {
    m.findManyEvt
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        ligne("ok", { inviteeEmail: "A@example.com" }),
        ligne("autre", { inviteeEmail: "b@example.com" }),
      ]);
    m.findSub.mockResolvedValueOnce({ contactEmailHash: "h:a@example.com" });
    const r = await lireRendezVousCalendlyDeLaFiche("sub1", MAINTENANT);
    if (r.etat !== "aucun") throw new Error();
    expect(r.nonRattaches.map((x) => x.id)).toEqual(["ok"]);
    // Lecture seule : aucune écriture n'existe sur le double.
    const where = m.findManyEvt.mock.calls[1]![0].where;
    expect(where).toMatchObject({ linkedSubmissionId: null, linkedJobApplicationId: null });
  });

  it("sans submissionId : rattachement impossible, aucune lecture", async () => {
    expect(await lireRendezVousCalendlyDeLaFiche(null)).toEqual({ etat: "sans_dossier" });
    expect(m.findManyEvt).not.toHaveBeenCalled();
  });

  it("panne de lecture : « lecture impossible », ne lève pas", async () => {
    m.findManyEvt.mockRejectedValueOnce(new Error("boom a@example.com"));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(await lireRendezVousCalendlyDeLaFiche("sub1")).toEqual({ etat: "lecture_impossible" });
    expect(JSON.stringify(warn.mock.calls)).not.toContain("example.com");
    warn.mockRestore();
  });
});
