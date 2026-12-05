// Webhook Calendly : une annulation ou une absence doit enrichir LA ligne visée, pas seulement
// « les 25 rendez-vous les plus proches » du sondage.
//
// Constaté par essai de bout en bout (agenda de 30 rendez-vous à venir) : `invitee.canceled` rendait 200,
// le sondage ne regardait que les 25 plus proches (`MAX_PER_RUN`), et la ligne annulée restait « scheduled »
// — donc rappelée (J-1, H-1) à une personne qui avait annulé.

import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const enrichir = vi.fn(async (..._a: unknown[]) => ({ ok: true, updatedFields: ["status"] }));
const sonder = vi.fn(async (..._a: unknown[]) => ({ ok: true }));
const chercher = vi.fn(async (..._a: unknown[]): Promise<{ id: string } | null> => ({
  id: "ligne-visee",
}));

vi.mock("@/lib/prisma", () => ({
  prisma: { calendlyEvent: { findFirst: (...a: unknown[]) => chercher(...a) } },
}));
vi.mock("@/server/calendly/enrich", () => ({
  enrichCalendlyEvent: (...a: unknown[]) => enrichir(...a),
}));
vi.mock("@/server/calendly/refresh", () => ({
  refreshUpcomingCalendlyEvents: (...a: unknown[]) => sonder(...a),
}));
vi.mock("@/server/calendly/discover", () => ({
  discoverNewCalendlyEvents: async () => ({ ok: true }),
}));
vi.mock("@/server/calendly/revalider-creneaux", () => ({ invaliderCreneaux: () => undefined }));
vi.mock("@/lib/rate-limit", () => ({ checkRateLimit: async () => ({ allowed: true }) }));
vi.mock("@/lib/security/ip-hash", () => ({ hashIp: () => "h" }));
vi.mock("@/server/notifications", () => ({ notify: async () => ({ ok: true }) }));
vi.mock("@sentry/nextjs", () => ({ captureException: () => undefined }));

const CLE = "cle-de-test";
const INVITEE = "https://api.calendly.com/scheduled_events/E1/invitees/I1";
const EVENT = "https://api.calendly.com/scheduled_events/E1";

async function envoyer(event: string, payload: Record<string, unknown>) {
  process.env["CALENDLY_WEBHOOK_SIGNING_KEY"] = CLE;
  const { POST } = await import("../route");
  const { NextRequest } = await import("next/server");
  const corps = JSON.stringify({ event, payload });
  const t = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", CLE).update(`${t}.${corps}`).digest("hex");
  return POST(
    new NextRequest("http://localhost/api/calendly/webhook", {
      method: "POST",
      body: corps,
      headers: { "Calendly-Webhook-Signature": `t=${t},v1=${sig}`, "x-forwarded-for": "10.0.0.1" },
    }),
  );
}

beforeEach(() => vi.clearAllMocks());

describe("webhook Calendly — la ligne visée est enrichie d'abord", () => {
  it("invitee.canceled : enrichit la ligne de l'invitee annulé, puis lance le sondage", async () => {
    const r = await envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
    expect(r.status).toBe(200);
    expect(chercher).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(chercher.mock.calls[0])).toContain(INVITEE);
    expect(enrichir).toHaveBeenCalledWith("ligne-visee", expect.anything());
    expect(sonder).toHaveBeenCalledTimes(1);
  });

  it("invitee_no_show.created : retrouve la ligne par `payload.invitee`", async () => {
    await envoyer("invitee_no_show.created", {
      uri: "https://api.calendly.com/invitee_no_shows/N1",
      invitee: INVITEE,
    });
    expect(JSON.stringify(chercher.mock.calls[0])).toContain(INVITEE);
    expect(enrichir).toHaveBeenCalledWith("ligne-visee", expect.anything());
  });

  it("ligne inconnue : rien à enrichir, le sondage passe quand même, réponse 200", async () => {
    chercher.mockResolvedValueOnce(null);
    const r = await envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
    expect(r.status).toBe(200);
    expect(enrichir).not.toHaveBeenCalled();
    expect(sonder).toHaveBeenCalledTimes(1);
  });

  it("une panne de l'enrichissement ciblé ne coupe pas le sondage (le sondage rattrape)", async () => {
    enrichir.mockRejectedValueOnce(new Error("api down"));
    const r = await envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
    expect(r.status).toBe(200);
    expect(sonder).toHaveBeenCalledTimes(1);
  });

  // Simule la sémantique SQL de Prisma : `not` et `NOT` écartent les NULL ; seul `OR [{null}, {not}]` les garde.
  function ligneTrouvee(where: Record<string, unknown>, nom: string | null): boolean {
    const ou = where["OR"] as Array<{ inviteeName: null | { not: string } }> | undefined;
    const non = where["NOT"] as { inviteeName: string } | undefined;
    if (ou) {
      return ou.some((c) =>
        c.inviteeName === null ? nom === null : nom !== null && nom !== c.inviteeName.not,
      );
    }
    if (non) return nom !== null && nom !== non.inviteeName;
    return true;
  }

  it("ligne effacée (RGPD) : l'enrichissement n'est PAS appelé, il ne re-remplirait pas l'effacement", async () => {
    const { ERASED_PLACEHOLDER } = await import("@/lib/rgpd-erase");
    chercher.mockImplementationOnce(async (...a: unknown[]) => {
      const { where } = a[0] as { where: Record<string, unknown> };
      return ligneTrouvee(where, ERASED_PLACEHOLDER) ? { id: "ligne-effacee" } : null;
    });
    const r = await envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
    expect(r.status).toBe(200);
    expect(enrichir).not.toHaveBeenCalled();
    expect(sonder).toHaveBeenCalledTimes(1);
  });

  it("ligne sans nom (NULL) : l'enrichissement EST appelé", async () => {
    chercher.mockImplementationOnce(async (...a: unknown[]) => {
      const { where } = a[0] as { where: Record<string, unknown> };
      return ligneTrouvee(where, null) ? { id: "ligne-sans-nom" } : null;
    });
    await envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
    expect(enrichir).toHaveBeenCalledWith("ligne-sans-nom", expect.anything());
  });

  it("un enrichissement qui traîne est borné : la réponse n'attend pas plus de ~3 s", async () => {
    enrichir.mockImplementationOnce(() => new Promise(() => undefined));
    await import("../route");
    await import("next/server");
    vi.useFakeTimers();
    try {
      const p = envoyer("invitee.canceled", { uri: INVITEE, event: EVENT });
      await vi.advanceTimersByTimeAsync(3500);
      const r = await p;
      expect(r.status).toBe(200);
      expect(sonder).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});
