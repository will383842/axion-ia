// @vitest-environment node
// Gestes sur une fiche de candidat apporteur, et fiche de la personne : mêmes droits que la rubrique.

import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  role: "editor",
  details: {} as Record<string, string>,
  ecrire: vi.fn(async () => ({ count: 1 })),
  repondre: vi.fn(async () => ({ id: "r1" })),
}));
const ID = "11111111-1111-4111-8111-111111111111";
const APPORTEUR = { unifiedType: "recrutement", subType: "candidature-commerciale" };

vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "a1", role: h.role } }) }));
vi.mock("@/lib/prisma", () => {
  const fiche = () => ({
    id: ID,
    type: "contact",
    locale: "fr",
    details: h.details,
    contactName: "Camille Exemple",
    contactEmail: "camille@example.com",
    contactPhone: null,
    ficheClientId: null,
    submittedAt: new Date("2026-12-01T10:00:00Z"),
    deletedAt: null,
  });
  const p: Record<string, unknown> = {
    submission: {
      findUnique: async () => fiche(),
      findMany: async () => [fiche()],
      update: h.ecrire,
      updateMany: h.ecrire,
    },
    submissionReply: {
      create: h.repondre,
      findUnique: async () => ({ deliveryStatus: "sent", errorMsg: null, retryCount: 0 }),
    },
    activityLog: { create: async () => ({}) },
    jobApplication: { findMany: async () => [] },
    rencontreParticipant: { findMany: async () => [] },
    $queryRaw: async () => [],
  };
  p.$transaction = async (x: unknown) =>
    typeof x === "function" ? (x as (t: unknown) => unknown)(p) : Promise.all(x as unknown[]);
  return { prisma: p };
});
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn(), captureMessage: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), updateTag: vi.fn() }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("@/server/queue/queues", () => ({ enqueueEmail: vi.fn() }));
vi.mock("@/features/commercial-application/relances-lead-apporteur", () => ({
  annulerRelancesLeadApporteur: vi.fn(),
}));

import { lireFichePersonne } from "@/features/personne/fiche-personne";
import { updateSubmissionAction } from "../actions";
import {
  archiveSubmissionAction,
  bulkArchiveSubmissionsAction,
  bulkCorbeilleCandidatsAction,
  getReplyDeliveryStatusAction,
  markNeedsAttentionAction,
  marquerPretASignerAction,
  replyToSubmissionAction,
  softDeleteSubmissionAction,
} from "../reply-actions";

const noter = () => {
  const f = new FormData();
  f.set("id", ID);
  f.set("internalNotes", "note");
  return updateSubmissionAction({ ok: true }, f);
};

beforeEach(() => {
  vi.clearAllMocks();
  h.role = "editor";
  h.details = APPORTEUR;
});

describe("rédacteur : aucun geste sur un candidat apporteur", () => {
  it("rien n'est écrit, rien n'est envoyé", async () => {
    expect((await softDeleteSubmissionAction(ID)).ok).toBe(false);
    expect((await bulkCorbeilleCandidatsAction([ID])).ok).toBe(false);
    expect((await archiveSubmissionAction(ID)).ok).toBe(false);
    expect((await bulkArchiveSubmissionsAction([ID])).archived).toBe(0);
    expect((await markNeedsAttentionAction(ID, true)).ok).toBe(false);
    expect((await marquerPretASignerAction(ID)).ok).toBe(false);
    expect((await noter()).ok).toBe(false);
    expect(
      (await replyToSubmissionAction({ submissionId: ID, subject: "Objet", bodyMarkdown: "x" })).ok,
    ).toBe(false);
    expect(await getReplyDeliveryStatusAction("r1")).toBeNull();
    expect(h.ecrire).not.toHaveBeenCalled();
    expect(h.repondre).not.toHaveBeenCalled();
  });

  it("un message ordinaire se classe toujours", async () => {
    h.details = { unifiedType: "presse" };
    expect((await noter()).ok).toBe(true);
    expect((await bulkArchiveSubmissionsAction([ID])).archived).toBe(1);
    expect((await markNeedsAttentionAction(ID, true)).ok).toBe(true);
  });
});

it.each(["admin", "super_admin"])("%s : les gestes restent ouverts", async (role) => {
  h.role = role;
  expect((await noter()).ok).toBe(true);
  expect((await bulkArchiveSubmissionsAction([ID])).archived).toBe(1);
});

it("fiche de la personne : sans le droit, ni trace, ni nom, ni adresse du candidat", async () => {
  const ferme = await lireFichePersonne("a".repeat(64));
  expect(ferme).toMatchObject({ nom: null, traces: [], adresses: [] });
  const ouvert = await lireFichePersonne("a".repeat(64), true);
  expect(ouvert.nom).toBe("Camille Exemple");
});
