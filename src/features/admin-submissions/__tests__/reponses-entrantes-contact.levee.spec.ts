// Lot de suivi L5c : la levée de la réservation d'une alerte non partie (`leverReservation`) :
// deux essais, puis un journal neutre sans identifiant ; et réservation levée quand le hub
// répond « plafond atteint » (`rateLimited`).
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ prisma: null as unknown, notify: vi.fn() }));
vi.mock("@/lib/prisma", () => ({
  get prisma() {
    return h.prisma;
  },
}));
vi.mock("@/server/notifications", () => ({ notify: h.notify }));

import { alerterReponsesRecues } from "../reponses-entrantes-contact";

const MAINTENANT = new Date("2026-12-13T12:00:00Z");
const ID_LIGNE = "ir-secret-123";

interface Appel {
  where: { id: string; notifieLe?: null };
  data: { notifieLe: Date | null };
}

/** Une seule ligne à alerter ; `echecsLevee` = nombre de levées qui lèvent une erreur. */
function creerPrisma(echecsLevee: number) {
  let notifieLe: Date | null = null;
  let restants = echecsLevee;
  const updateMany = vi.fn(async (a: Appel) => {
    if ("notifieLe" in a.where) {
      if (notifieLe !== null) return { count: 0 };
      notifieLe = a.data.notifieLe;
      return { count: 1 };
    }
    if (restants > 0) {
      restants -= 1;
      throw new Error(`panne base ${ID_LIGNE}`);
    }
    notifieLe = a.data.notifieLe;
    return { count: 1 };
  });
  return {
    etat: () => notifieLe,
    updateMany,
    client: { findUnique: vi.fn(async () => null) },
    submissionInboundReply: {
      findMany: vi.fn(async () => [
        {
          id: ID_LIGNE,
          submissionId: "s1",
          receivedAt: new Date("2026-12-13T08:47:00Z"),
          submission: {
            type: "contact",
            details: { unifiedType: "audit" },
            submittedAt: new Date("2026-12-09T08:00:00Z"),
            ficheClientId: null,
          },
        },
      ]),
      updateMany,
    },
  };
}

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  h.notify.mockReset();
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});

describe("leverReservation (via alerterReponsesRecues)", () => {
  it("le hub répond rateLimited : l'alerte n'est pas comptée et la réservation est levée", async () => {
    const base = creerPrisma(0);
    h.prisma = base;
    h.notify.mockResolvedValue({ ok: true, rateLimited: true });
    expect(await alerterReponsesRecues(MAINTENANT)).toBe(0);
    expect(h.notify).toHaveBeenCalledTimes(1);
    expect(base.etat()).toBeNull();
    // 1 réservation + 1 levée réussie du premier coup.
    expect(base.updateMany).toHaveBeenCalledTimes(2);
  });

  it("une levée qui échoue une fois est rejouée et réussit : aucun journal d'abandon", async () => {
    const base = creerPrisma(1);
    h.prisma = base;
    h.notify.mockResolvedValue({ ok: true, rateLimited: true });
    await alerterReponsesRecues(MAINTENANT);
    expect(base.updateMany).toHaveBeenCalledTimes(3);
    expect(base.etat()).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it("deux essais ratés : journal neutre, sans identifiant de ligne ni de message", async () => {
    const base = creerPrisma(2);
    h.prisma = base;
    h.notify.mockResolvedValue({ ok: false });
    expect(await alerterReponsesRecues(MAINTENANT)).toBe(0);
    expect(base.updateMany).toHaveBeenCalledTimes(3);
    expect(base.etat()).not.toBeNull();
    const journal = warn.mock.calls.map((c) => c.map(String).join(" ")).join("\n");
    expect(journal).toContain("réservation d'une alerte non levée après 2 essais");
    expect(journal).not.toContain(ID_LIGNE);
  });
});
