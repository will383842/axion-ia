/**
 * Un échange apporteur rejoint son dossier tout seul — sans jamais déplacer un
 * rattachement existant (2026-09-19, refondu 2026-12-07).
 *
 * La règle de rattachement vit dans `assurerFicheApporteur` (cas : `assurer-fiche-apporteur.spec.ts`).
 * Ici : l'ENRICHISSEMENT la déclenche avec l'adresse FRAÎCHE confirmée par l'API, ne l'appelle pas
 * sans adresse, et un échec ne fait jamais échouer l'enrichissement.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const updateMany = vi.fn();
const findUnique = vi.fn();
const update = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      updateMany: (...a: unknown[]) => updateMany(...a),
      findUnique: (...a: unknown[]) => findUnique(...a),
      update: (...a: unknown[]) => update(...a),
    },
  },
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string | null | undefined) => (e ? `h-${e.toLowerCase()}` : null),
}));

const fetchInvitee = vi.fn();
vi.mock("../api", () => ({
  isCalendlyApiConfigured: () => true,
  fetchCalendlyInvitee: (...a: unknown[]) => fetchInvitee(...a),
}));
const assurer = vi.fn();
vi.mock("../assurer-fiche-apporteur", () => ({
  assurerFicheApporteur: (...a: unknown[]) => assurer(...a),
}));
vi.mock("@/server/notifications", () => ({ notify: vi.fn() }));
vi.mock("@/server/crm-sync", () => ({ syncCalendlyEventToCrm: vi.fn() }));
const captureException = vi.fn();
vi.mock("@sentry/nextjs", () => ({
  captureException: (...a: unknown[]) => captureException(...a),
}));

import { enrichCalendlyEvent } from "../enrich";

beforeEach(() => {
  vi.clearAllMocks();
  updateMany.mockResolvedValue({ count: 1 });
  update.mockResolvedValue({});
  assurer.mockResolvedValue({ etat: "ignore", motif: "adresse_non_confirmee" });
});

describe("enrichCalendlyEvent → rattachement", () => {
  function row(o: Record<string, unknown> = {}) {
    return {
      id: "evt_1",
      eventUri: "https://api.calendly.com/scheduled_events/E",
      inviteeUri: "https://api.calendly.com/scheduled_events/E/invitees/I",
      inviteeName: null,
      inviteeEmail: null,
      inviteePhone: null,
      startTime: null,
      endTime: null,
      location: null,
      status: "scheduled",
      eventTypeName: "echange-apporteur",
      eventTypeSlug: "echange-apporteur",
      cancelUrl: null,
      rescheduleUrl: null,
      rawPayload: {},
      linkedSubmissionId: null,
      linkedJobApplicationId: null,
      ...o,
    };
  }
  function api() {
    return {
      ok: true as const,
      data: {
        inviteeName: "Léa",
        inviteeEmail: "lea@example.com",
        inviteePhone: null,
        startTime: new Date("2026-09-22T08:00:00Z"),
        endTime: new Date("2026-09-22T08:15:00Z"),
        timezone: "Europe/Paris",
        location: null,
        calendlyStatus: "active",
        noShow: false,
        cancelUrl: null,
        rescheduleUrl: null,
        eventTypeName: "Échange apporteur d'affaires (15 min)",
        answersText: null,
        raw: { invitee: {}, event: {} },
      },
    };
  }

  it("assure la fiche avec l'adresse que l'enrichissement vient d'apprendre", async () => {
    findUnique.mockResolvedValueOnce(row());
    fetchInvitee.mockResolvedValueOnce(api());
    assurer.mockResolvedValueOnce({ etat: "rattache", submissionId: "sub_lea", critere: "email" });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res.ok).toBe(true);
    expect(assurer).toHaveBeenCalledTimes(1);
    expect(assurer.mock.calls[0]?.[0]).toBe("evt_1");
    expect(assurer.mock.calls[0]?.[1]).toMatchObject({
      source: "enrichissement",
      confirme: { email: "lea@example.com", nom: "Léa" },
    });
  });

  it("sans adresse confirmée par l'API, la fonction commune n'est pas appelée", async () => {
    findUnique.mockResolvedValueOnce(row({ inviteeEmail: "forge@example.com" }));
    const sansAdresse = api();
    sansAdresse.data.inviteeEmail = "";
    fetchInvitee.mockResolvedValueOnce(sansAdresse);

    const res = await enrichCalendlyEvent("evt_1");

    expect(res.ok).toBe(true);
    expect(assurer).not.toHaveBeenCalled();
  });

  it("un échec de la fonction commune ne fait pas échouer l'enrichissement", async () => {
    findUnique.mockResolvedValueOnce(row());
    fetchInvitee.mockResolvedValueOnce(api());
    assurer.mockRejectedValueOnce(new Error("base injoignable"));

    const res = await enrichCalendlyEvent("evt_1");

    expect(res.ok).toBe(true);
    expect(captureException).toHaveBeenCalled();
  });
});
