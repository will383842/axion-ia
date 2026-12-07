// Annulation automatique d'une réservation faite directement sur calendly.com
// par une adresse interdite de réservation.

import { describe, it, expect, vi, beforeEach } from "vitest";

const fetchInviteeMock = vi.fn();
vi.mock("../api", () => ({
  isCalendlyApiConfigured: () => Boolean(process.env.CALENDLY_API_TOKEN?.trim()),
  fetchCalendlyInvitee: (...args: unknown[]) => fetchInviteeMock(...args),
}));

const notifyMock = vi.fn();
vi.mock("@/server/notifications", () => ({
  notify: (...args: unknown[]) => notifyMock(...args),
}));

const findUniqueMock = vi.fn();
const updateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: {
      findUnique: (...args: unknown[]) => findUniqueMock(...args),
      update: (...args: unknown[]) => updateMock(...args),
    },
  },
}));

vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

const syncCrmMock = vi.fn();
vi.mock("@/server/crm-sync", () => ({
  syncCalendlyEventToCrm: (...args: unknown[]) => syncCrmMock(...args),
}));

const annulerMock = vi.fn();
vi.mock("../annulation", () => ({
  annulerRendezVous: (...args: unknown[]) => annulerMock(...args),
}));

const creerFicheMock = vi.fn();
vi.mock("../fiche-rendez-vous-apporteur", () => ({
  creerFicheDepuisRendezVous: (...args: unknown[]) => creerFicheMock(...args),
}));

const rattacherMock = vi.fn();
vi.mock("../rattachement-apporteur", () => ({
  rattacherEchangeApporteur: (...args: unknown[]) => rattacherMock(...args),
}));

import { enrichCalendlyEvent } from "../enrich";

const ADRESSE_INTERDITE = "adresse-interdite-test@example.com";

function ligne(overrides: Record<string, unknown> = {}) {
  return {
    id: "evt_1",
    eventUri: "https://api.calendly.com/scheduled_events/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    inviteeUri: "https://api.calendly.com/scheduled_events/E/invitees/I",
    inviteeName: null,
    inviteeEmail: null,
    inviteePhone: null,
    startTime: null,
    endTime: null,
    location: null,
    status: "scheduled",
    eventTypeName: "premier-contact",
    eventTypeSlug: "premier-contact",
    cancelUrl: null,
    rescheduleUrl: null,
    capturedAt: new Date("2026-12-08T10:00:00Z"),
    notes: null,
    ...overrides,
  };
}

function api(email: string) {
  return {
    ok: true as const,
    data: {
      inviteeName: "Personne Test",
      inviteeEmail: email,
      inviteePhone: null,
      startTime: new Date("2026-12-20T09:00:00Z"),
      endTime: new Date("2026-12-20T09:30:00Z"),
      timezone: "Europe/Paris",
      location: null,
      calendlyStatus: "active",
      noShow: false,
      cancelUrl: null,
      rescheduleUrl: null,
      eventTypeName: "Premier contact",
      answersText: null,
      raw: { invitee: { status: "active" }, event: { status: "active" } },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  process.env.CALENDLY_API_TOKEN = "pat_test";
  updateMock.mockResolvedValue({});
  notifyMock.mockResolvedValue({ ok: true, channels: {} });
  syncCrmMock.mockResolvedValue(undefined);
  annulerMock.mockReset();
});

function statutEcrit(): unknown {
  return (updateMock.mock.calls[0]?.[0] as { data: Record<string, unknown> } | undefined)?.data?.[
    "status"
  ];
}

describe("annulation automatique d'une adresse interdite", () => {
  it("réservation postérieure à l'interdiction : une annulation, canceled, ni CRM ni fiche", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));
    annulerMock.mockResolvedValueOnce({ ok: true, deja: false });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ ok: true, interdit: true });
    expect(annulerMock).toHaveBeenCalledTimes(1);
    expect(annulerMock).toHaveBeenCalledWith(
      "https://api.calendly.com/scheduled_events/aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee",
    );
    expect(statutEcrit()).toBe("canceled");
    const { data } = updateMock.mock.calls[0]?.[0] as { data: Record<string, unknown> };
    expect(String(data["notes"])).toContain("Annulé automatiquement : adresse interdite");
    expect(syncCrmMock).not.toHaveBeenCalled();
    expect(rattacherMock).not.toHaveBeenCalled();
    expect(creerFicheMock).not.toHaveBeenCalled();
  });

  it("réservation antérieure à l'interdiction : rien", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne({ capturedAt: new Date("2026-11-01T10:00:00Z") }));
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).not.toHaveProperty("interdit");
    expect(annulerMock).not.toHaveBeenCalled();
    expect(statutEcrit()).toBeUndefined();
  });

  it("échec de l'annulation : reste scheduled, alerte dédupliquée par ligne", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));
    annulerMock.mockResolvedValueOnce({ ok: false, raison: "silence" });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).not.toHaveProperty("interdit");
    expect(statutEcrit()).toBeUndefined();
    const alerte = notifyMock.mock.calls[0]?.[0] as { category: string };
    expect(alerte.category).toBe("MONITORING_ALERT");
    expect(alerte).toMatchObject({ dedupKey: expect.stringContaining("interdit") });
    expect(alerte).toMatchObject({ dedupKey: expect.stringContaining("evt_1") });
  });

  it("adresse normale : inchangé", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api("quelquun@example.com"));

    const res = await enrichCalendlyEvent("evt_1");

    expect(res.ok).toBe(true);
    expect(res).not.toHaveProperty("interdit");
    expect(annulerMock).not.toHaveBeenCalled();
    expect(statutEcrit()).toBeUndefined();
  });
});
