// Le bouton « Envoyer le contrat » de la liste des candidats apporteurs a besoin de
// l'échange sur lequel « Retenu » est noté. `lireSuiviInvitationListe` le choisit :
//   · un échange ANNULÉ ne porte jamais le bouton ;
//   · un événement qui n'est pas un échange apporteur est ignoré ;
//   · deux « Retenu » : le plus récemment noté ;
//   · une décision « Non retenu » plus récente l'emporte : pas d'identifiant.

import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ evenements: [] as Array<Record<string, unknown>> }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    submission: {
      findMany: async () => [{ id: "s1", contactEmailHash: "h1" }],
    },
    emailLog: {
      findMany: async () => [
        {
          template: "apporteur-invitation-appel",
          entityId: "s1",
          createdAt: new Date("2026-10-01T10:00:00Z"),
        },
      ],
    },
    calendlyEvent: { findMany: async () => db.evenements },
    submissionInboundReply: { findMany: async () => [] },
  },
}));
vi.mock("@/lib/observability/sentry-capture", () => ({ capturerException: vi.fn() }));
vi.mock("@/lib/pii-crypto", () => ({ decryptPii: (v: string) => v }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));

import { lireSuiviInvitationListe } from "../invitation-apporteur";

const TYPE_APPORTEUR = "Échange apporteur d'affaires (15 min)";

function evenement(
  id: string,
  over: {
    status?: string;
    type?: string;
    decision?: "retenu" | "non_retenu";
    noteLe?: string;
    priseLe?: string;
  } = {},
) {
  return {
    id,
    linkedSubmissionId: "s1",
    eventTypeName: over.type ?? TYPE_APPORTEUR,
    status: over.status ?? "active",
    startTime: new Date("2026-10-02T10:00:00Z"),
    capturedAt: new Date(over.priseLe ?? "2026-10-01T12:00:00Z"),
    suivi: over.decision
      ? {
          issue: null,
          decision: over.decision,
          renseigneLe: new Date(over.noteLe ?? "2026-10-03T10:00:00Z"),
        }
      : null,
  };
}

async function suivi() {
  return (await lireSuiviInvitationListe(["s1"])).get("s1");
}

beforeEach(() => {
  db.evenements = [];
});

describe("l'échange « Retenu » choisi pour le bouton de la liste", () => {
  it("un échange apporteur noté retenu : son identifiant", async () => {
    db.evenements = [evenement("evt_a", { decision: "retenu" })];
    expect((await suivi())?.echangeRetenuId).toBe("evt_a");
  });

  it("un événement qui n'est pas un échange apporteur : pas d'identifiant", async () => {
    db.evenements = [evenement("evt_a", { type: "Appel de découverte", decision: "retenu" })];
    expect((await suivi())?.echangeRetenuId).toBeUndefined();
  });

  it("un échange annulé : pas d'identifiant", async () => {
    db.evenements = [evenement("evt_a", { status: "canceled", decision: "retenu" })];
    expect((await suivi())?.echangeRetenuId).toBeUndefined();
  });

  it("deux « retenu » : le plus récemment noté", async () => {
    db.evenements = [
      evenement("evt_vieux", { decision: "retenu", noteLe: "2026-10-03T10:00:00Z" }),
      evenement("evt_recent", { decision: "retenu", noteLe: "2026-10-09T10:00:00Z" }),
      evenement("evt_milieu", { decision: "retenu", noteLe: "2026-10-05T10:00:00Z" }),
    ];
    expect((await suivi())?.echangeRetenuId).toBe("evt_recent");
  });

  it("un « non retenu » plus récent l'emporte : pas d'identifiant", async () => {
    db.evenements = [
      evenement("evt_a", { decision: "retenu", noteLe: "2026-10-03T10:00:00Z" }),
      evenement("evt_b", { decision: "non_retenu", noteLe: "2026-10-09T10:00:00Z" }),
    ];
    const s = await suivi();
    expect(s?.decision?.type).toBe("non-retenu");
    expect(s?.echangeRetenuId).toBeUndefined();
  });
});

describe("le jour de la réservation", () => {
  it("la plus récente des réservations non annulées", async () => {
    db.evenements = [
      evenement("a", { priseLe: "2026-10-02T09:00:00Z" }),
      evenement("b", { priseLe: "2026-10-06T09:00:00Z" }),
      evenement("c", { priseLe: "2026-10-09T09:00:00Z", status: "canceled" }),
    ];
    expect((await suivi())?.reservationLe).toEqual(new Date("2026-10-06T09:00:00Z"));
  });
});

describe("la date de réservation est celle de Calendly, pas celle de notre ligne", () => {
  it("la ligne créée après coup garde l'heure de la réservation", async () => {
    db.evenements = [
      {
        ...evenement("a", { priseLe: "2026-10-02T10:09:00Z" }),
        rawPayload: { invitee: { created_at: "2026-10-02T10:00:00Z" } },
      },
    ];
    expect((await suivi())?.reservationLe).toEqual(new Date("2026-10-02T10:00:00Z"));
  });
});
