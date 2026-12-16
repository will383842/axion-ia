// Annulation automatique d'une réservation faite directement sur calendly.com
// par une adresse interdite de réservation.

import { describe, it, expect, vi, beforeEach } from "vitest";
import { fauxInterdictions } from "./faux-interdictions";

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
    interdictionReservation: { findFirst: (a: never) => fauxInterdictions.findFirst(a) },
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

const proposerMock = vi.fn();
vi.mock("@/features/apporteurs-reseau/rapprochement-rendez-vous", () => ({
  proposerPourRendezVous: (...a: unknown[]) => proposerMock(...a),
  erreurRapprochement: (e: unknown) => e,
}));
const metaMock = vi.fn();
vi.mock("@/server/meta/schedule-apporteur", () => ({
  envoyerScheduleApporteur: (...a: unknown[]) => metaMock(...a),
}));
const plausibleMock = vi.fn();
vi.mock("@/lib/analytics/plausible-serveur", () => ({
  emettreEvenementPlausible: (...a: unknown[]) => plausibleMock(...a),
}));
const vslMock = vi.fn();
vi.mock("@/features/commercial-application/lead-vsl-details", () => ({
  majMessageVsl: (...a: unknown[]) => vslMock(...a),
}));
const relancesMock = vi.fn();
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: (...a: unknown[]) => relancesMock(...a),
}));
const visioMock = vi.fn();
vi.mock("../rattachement-demande-page", () => ({
  rattacherVisioDemandePage: (...a: unknown[]) => visioMock(...a),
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

function api(
  email: string,
  over: Record<string, unknown> = {},
  invitee: Record<string, unknown> = {},
) {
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
      ...over,
      cancelUrl: null,
      rescheduleUrl: null,
      eventTypeName: "Premier contact",
      answersText: null,
      raw: { invitee: { status: "active", ...invitee }, event: { status: "active" } },
    },
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  fauxInterdictions.reinitialiser();
  fauxInterdictions.inserer(ADRESSE_INTERDITE);

  process.env.CALENDLY_API_TOKEN = "pat_test";
  updateMock.mockResolvedValue({});
  notifyMock.mockResolvedValue({ ok: true, channels: {} });
  syncCrmMock.mockResolvedValue(undefined);
  annulerMock.mockReset();
  vi.mocked(proposerMock).mockResolvedValue(0);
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

    expect(res).toMatchObject({ ok: true, bloque: true });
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

    expect(res).not.toHaveProperty("bloque");
    expect(annulerMock).not.toHaveBeenCalled();
    expect(statutEcrit()).toBeUndefined();
  });

  it("échec de l'annulation : reste scheduled, alerte dédupliquée par ligne", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));
    annulerMock.mockResolvedValueOnce({ ok: false, raison: "silence" });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ ok: true, bloque: true });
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
    expect(res).not.toHaveProperty("bloque");
    expect(annulerMock).not.toHaveBeenCalled();
    expect(statutEcrit()).toBeUndefined();
  });
});

/** Tout ce qui ne doit JAMAIS partir pour une réservation bloquée. */
function aucuneSortie(): void {
  expect(syncCrmMock).not.toHaveBeenCalled();
  expect(rattacherMock).not.toHaveBeenCalled();
  expect(creerFicheMock).not.toHaveBeenCalled();
  expect(proposerMock).not.toHaveBeenCalled();
  expect(metaMock).not.toHaveBeenCalled();
  expect(plausibleMock).not.toHaveBeenCalled();
  expect(vslMock).not.toHaveBeenCalled();
  expect(relancesMock).not.toHaveBeenCalled();
  expect(visioMock).not.toHaveBeenCalled();
}

function ecriture(): Record<string, unknown> {
  return (updateMock.mock.calls[0]?.[0] as { data: Record<string, unknown> }).data;
}

describe("réservation bloquée : sortie anticipée même si l'annulation échoue", () => {
  it.each([
    ["silence", { ok: false, raison: "silence" }],
    ["refus", { ok: false, raison: "refuse" }],
  ])("annulation en échec (%s) : bloque, rien ne sort, ligne scheduled", async (_n, issue) => {
    findUniqueMock.mockResolvedValueOnce(ligne({ eventTypeName: "echange-apporteur" }));
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));
    annulerMock.mockResolvedValueOnce(issue);

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ ok: true, bloque: true });
    expect(statutEcrit()).toBeUndefined();
    aucuneSortie();
    // Aucun marqueur « Call Booked » / « Schedule » posé dans la charge brute.
    const brut = ecriture()["rawPayload"] as Record<string, unknown> | undefined;
    expect(brut?.["_callBookedServeur"]).toBeUndefined();
    expect(brut?.["_scheduleMeta"]).toBeUndefined();
  });

  it("alerte d'échec : jamais l'adresse en clair", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE));
    annulerMock.mockResolvedValueOnce({ ok: false, raison: "silence" });

    await enrichCalendlyEvent("evt_1");

    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(notifyMock.mock.calls)).not.toContain("adresse-interdite-test");
  });

  it("annulation réussie : ni Meta, ni Plausible, ni relances, ni vsl ; alerte sans adresse ni téléphone", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne({ eventTypeName: "echange-apporteur" }));
    fetchInviteeMock.mockResolvedValueOnce(
      api(ADRESSE_INTERDITE, { inviteePhone: "+33 6 00 00 00 00" }),
    );
    annulerMock.mockResolvedValueOnce({ ok: true, deja: false });

    await enrichCalendlyEvent("evt_1");

    aucuneSortie();
    expect(notifyMock).toHaveBeenCalledTimes(1);
    const alerte = JSON.stringify(notifyMock.mock.calls);
    expect(alerte).not.toContain("adresse-interdite-test");
    expect(alerte).not.toContain("+33 6 00");
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({
      payload: expect.objectContaining({ annuleCarInterdit: true, inviteeEmail: "" }),
    });
  });
});

describe("chemin d'annulation normal : ligne scheduled vue annulée chez Calendly", () => {
  it("bloquée : pas de CRM « canceled », annuleCarInterdit posé, alerte sans adresse", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE, { calendlyStatus: "canceled" }));

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ ok: true, bloque: true });
    expect(annulerMock).not.toHaveBeenCalled();
    aucuneSortie();
    expect(notifyMock).toHaveBeenCalledTimes(1);
    expect(notifyMock.mock.calls[0]?.[0]).toMatchObject({
      payload: expect.objectContaining({ annuleCarInterdit: true }),
    });
    expect(JSON.stringify(notifyMock.mock.calls)).not.toContain("adresse-interdite-test");
  });

  it("annulation d'une adresse normale : CRM « canceled » inchangé", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(
      api("quelquun@example.com", { calendlyStatus: "canceled" }),
    );

    await enrichCalendlyEvent("evt_1");

    expect(syncCrmMock).toHaveBeenCalledWith(expect.objectContaining({ kind: "canceled" }));
  });

  it("réservation antérieure à l'interdiction annulée chez Calendly : CRM « canceled » normal", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne({ capturedAt: new Date("2026-11-01T10:00:00Z") }));
    fetchInviteeMock.mockResolvedValueOnce(api(ADRESSE_INTERDITE, { calendlyStatus: "canceled" }));

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).not.toHaveProperty("bloque");
    expect(syncCrmMock).toHaveBeenCalledWith(expect.objectContaining({ kind: "canceled" }));
  });
});

describe("date de réservation : invitee.created_at, repli sur capturedAt", () => {
  it("created_at antérieure à l'interdiction l'emporte sur une capture postérieure : rien", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(
      api(ADRESSE_INTERDITE, {}, { created_at: "2026-11-01T10:00:00Z" }),
    );

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).not.toHaveProperty("bloque");
    expect(annulerMock).not.toHaveBeenCalled();
  });

  it("created_at postérieure l'emporte sur une capture antérieure : annulée", async () => {
    findUniqueMock.mockResolvedValueOnce(ligne({ capturedAt: new Date("2026-11-01T10:00:00Z") }));
    fetchInviteeMock.mockResolvedValueOnce(
      api(ADRESSE_INTERDITE, {}, { created_at: "2026-12-08T10:00:00Z" }),
    );
    annulerMock.mockResolvedValueOnce({ ok: true, deja: false });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ bloque: true });
    expect(annulerMock).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["majuscules", ADRESSE_INTERDITE.toUpperCase()],
    ["+étiquette", ADRESSE_INTERDITE.replace("@", "+promo@")],
    ["espaces", `  ${ADRESSE_INTERDITE} `],
  ])("écriture différente de la même adresse (%s) : bloquée", async (_n, adresse) => {
    findUniqueMock.mockResolvedValueOnce(ligne());
    fetchInviteeMock.mockResolvedValueOnce(api(adresse));
    annulerMock.mockResolvedValueOnce({ ok: true, deja: false });

    const res = await enrichCalendlyEvent("evt_1");

    expect(res).toMatchObject({ bloque: true });
  });
});
