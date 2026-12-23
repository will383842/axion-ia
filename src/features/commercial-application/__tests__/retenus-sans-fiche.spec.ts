// Les RDV apporteur « Retenu » sans fiche (PLAN-FICHE-MANQUANTE § 4).

import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/rgpd-erase", () => ({ ERASED_PLACEHOLDER: "[effacé]" }));
const findMany = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { calendlyEvent: { findMany: (...a: unknown[]) => findMany(...a) } },
}));

import { lireRetenusSansFiche } from "../retenus-sans-fiche";

const ligne = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  eventTypeName: "Échange apporteur",
  typeRendezVous: "apporteur",
  inviteeName: "ANDELE",
  startTime: new Date("2026-12-01T10:00:00Z"),
  source: "api_poll",
  suivi: { renseigneLe: new Date("2026-12-02T10:00:00Z") },
  ...extra,
});

beforeEach(() => findMany.mockReset());

describe("lireRetenusSansFiche", () => {
  it("demande les RDV retenus, non annulés, sans aucun lien, non effacés", async () => {
    findMany.mockResolvedValue([]);
    await lireRetenusSansFiche();
    const where = findMany.mock.calls[0]![0].where;
    expect(where.linkedSubmissionId).toBeNull();
    expect(where.linkedJobApplicationId).toBeNull();
    expect(where.status).toEqual({ not: "canceled" });
    expect(where.suivi).toEqual({ is: { decision: "retenu" } });
    expect(JSON.stringify(where)).toContain("[effacé]");
  });

  it("rend la date de la décision, et écarte ce qui n'est pas un échange apporteur", async () => {
    findMany.mockResolvedValue([
      ligne("e1"),
      ligne("e2", { eventTypeName: "Diagnostic IA", typeRendezVous: "diagnostic" }),
    ]);
    const r = await lireRetenusSansFiche();
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({
      eventId: "e1",
      nomAffiche: "ANDELE",
      retenuLe: new Date("2026-12-02T10:00:00Z"),
    });
  });
});
