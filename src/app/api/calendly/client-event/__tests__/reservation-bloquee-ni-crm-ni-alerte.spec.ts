/**
 * Route PUBLIQUE `client-event` — une réservation BLOQUÉE (adresse interdite, réservation
 * postérieure à l'interdiction) ne part ni au CRM « booked » ni en alerte « nouvelle
 * réservation », que l'annulation ait réussi ou non (l'enrichissement rend `bloque: true`).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { fauxInterdictions } from "@/server/calendly/__tests__/faux-interdictions";
import { NextRequest } from "next/server";

vi.mock("@/lib/rate-limit", () => ({
  checkRateLimit: async () => ({
    allowed: true,
    count: 1,
    remaining: 4,
    resetAt: Date.now() + 60_000,
  }),
}));
vi.mock("@/lib/security/ip-hash", () => ({
  hashIp: (ip: string | null) => (ip ? `h-${ip}` : null),
}));
const notifier = vi.fn(async (..._a: unknown[]) => ({ ok: true, channels: {} }));
vi.mock("@/server/notifications", () => ({
  notify: (...a: unknown[]) => notifier(...a),
}));
vi.mock("@/server/google-calendar/events", () => ({ colorerReservationCalendly: vi.fn() }));

const enfilerCrm = vi.fn(async (..._a: unknown[]) => "evt");
vi.mock("@/server/crm-sync/enqueue", () => ({
  enqueueCrmSyncEvent: (...a: unknown[]) => enfilerCrm(...a),
  newCrmEventId: () => "id-1",
}));
vi.mock("@/lib/security/email-hash", () => ({
  hashEmailForLookup: (e: string) => (e ? `h-${e}` : null),
  normalizeEmail: (e: string) => e.trim().toLowerCase(),
}));

// Les e-mails client ne partent JAMAIS de cette route (seulement des passages
// planifiés de `rappels-appel.ts`) : on le vérifie quand même.
const enfilerEmail = vi.fn(async (..._a: unknown[]) => "job");
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enfilerEmail(...a),
}));

const enrichMock = vi.fn();
vi.mock("@/server/calendly/enrich", () => ({
  enrichCalendlyEvent: (...a: unknown[]) => enrichMock(...a),
}));
vi.mock("@/server/calendly/api", async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  isCalendlyApiConfigured: () => true,
}));

const calendlyFindUnique = vi.fn();
const calendlyCreate = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    interdictionReservation: { findFirst: (a: never) => fauxInterdictions.findFirst(a) },
    calendlyEvent: {
      findFirst: vi.fn(async () => null),
      findUnique: (...a: unknown[]) => calendlyFindUnique(...a),
      create: (...a: unknown[]) => calendlyCreate(...a),
    },
  },
}));

function requete(slug: string, email = "camille@exemple.test"): NextRequest {
  return new NextRequest("https://test.local/api/calendly/client-event", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      host: "test.local",
      "x-forwarded-proto": "https",
      origin: "https://test.local",
    },
    body: JSON.stringify({
      eventName: "calendly.event_scheduled",
      payload: { invitee: { name: "Camille", email } },
      eventTypeSlug: slug,
      pageUrl: "https://axion-ia.com/fr/appel",
    }),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  fauxInterdictions.reinitialiser();
  fauxInterdictions.inserer("adresse-interdite-test@example.com");

  process.env.CRM_SYNC_ENABLED = "true";
  calendlyCreate.mockResolvedValue({ id: "evt_1" });
  calendlyFindUnique.mockResolvedValue(null);
});

describe("réservation bloquée", () => {
  it("🔴 bloquée : ni CRM « booked », ni alerte de réservation", async () => {
    enrichMock.mockResolvedValue({ ok: true, updatedFields: [], answersText: null, bloque: true });
    const { POST } = await import("../route");
    const res = await POST(requete("premier-contact"));
    expect(res.status).toBe(200);
    expect(enfilerCrm).not.toHaveBeenCalled();
    expect(notifier).not.toHaveBeenCalled();
    expect(enfilerEmail).not.toHaveBeenCalled();
  });

  it("témoin : non bloquée, le CRM et l'alerte partent", async () => {
    enrichMock.mockResolvedValue({ ok: true, updatedFields: [], answersText: null });
    const { POST } = await import("../route");
    await POST(requete("premier-contact"));
    expect(enfilerCrm).toHaveBeenCalledTimes(1);
    expect(notifier).toHaveBeenCalledTimes(1);
  });

  it("🔴 enrichissement en échec + adresse interdite capturée : ni CRM, ni alerte", async () => {
    enrichMock.mockResolvedValue({ ok: false, reason: "api_error" });
    const { POST } = await import("../route");
    const res = await POST(requete("premier-contact", "adresse-interdite-test@example.com"));
    expect(res.status).toBe(200);
    expect(enfilerCrm).not.toHaveBeenCalled();
    expect(notifier).not.toHaveBeenCalled();
  });

  it("témoin : enrichissement en échec, adresse normale → CRM et alerte partent", async () => {
    enrichMock.mockResolvedValue({ ok: false, reason: "api_error" });
    const { POST } = await import("../route");
    await POST(requete("premier-contact"));
    expect(enfilerCrm).toHaveBeenCalledTimes(1);
    expect(notifier).toHaveBeenCalledTimes(1);
  });
});
