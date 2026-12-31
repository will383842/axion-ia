// Calendly enregistre pour un Meet une redirection ; l'e-mail porte le vrai lien.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    calendlyEvent: { findMany: (...a: unknown[]) => findMany(...a), update: vi.fn() },
  },
}));
const enqueueEmail = vi.fn();
vi.mock("@/server/queue/queues", () => ({
  enqueueEmail: (...a: unknown[]) => enqueueEmail(...a),
}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { executerPassage, PASSAGES } from "../rappels-appel";

const MAINTENANT = Date.UTC(2026, 9, 4, 10, 0, 0);
const REDIRECTION = "https://calendly.com/events/11111111-1111-4111-8111-111111111111/google_meet";
const MEET = "https://meet.google.com/abc-defg-hij";

const lieuEnvoye = () =>
  ((enqueueEmail.mock.calls[0] as unknown[])[3] as Record<string, unknown>)["lieu"];

beforeEach(() => {
  vi.clearAllMocks();
  enqueueEmail.mockResolvedValue({ enqueued: true });
  findMany.mockResolvedValue([
    {
      id: "evt_1",
      inviteeName: "Camille",
      inviteeEmail: "camille@example.invalid",
      startTime: new Date(MAINTENANT + 3 * 3_600_000),
      endTime: new Date(MAINTENANT + 3.5 * 3_600_000),
      location: REDIRECTION,
      rawPayload: null,
      cancelUrl: null,
      rescheduleUrl: null,
      eventTypeName: "Diagnostic IA",
      typeRendezVous: "diagnostic",
    },
  ]);
});
afterEach(() => vi.unstubAllGlobals());

const passage = PASSAGES.find((p) => p.job === "appel-confirme")!;

describe("lien de visio des rappels", () => {
  it("la redirection Calendly est résolue en lien Meet", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 302, headers: { location: MEET } })),
    );
    await executerPassage(passage, MAINTENANT);
    expect(lieuEnvoye()).toBe(MEET);
  });

  it("résolution en échec : l'e-mail part quand même, avec la valeur en base", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("injoignable")));
    await executerPassage(passage, MAINTENANT);
    expect(enqueueEmail).toHaveBeenCalledTimes(1);
    expect(lieuEnvoye()).toBe(REDIRECTION);
  });
});
