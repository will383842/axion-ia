/**
 * Le rôle « editor » est refusé (retour `{ ok:false }` en français, aucune écriture) sur le
 * benefit-gate, la suppression/désactivation d'expressions interdites, la suppression de
 * profils et de sources RSS.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const requireAdminMock = vi.fn();
const bannedUpdate = vi.fn();
const bannedDelete = vi.fn();
const distDelete = vi.fn();
const mixDelete = vi.fn();
const rssFind = vi.fn();
const rssDelete = vi.fn();
const writeConfig = vi.fn();

vi.mock("@/lib/prisma", () => ({
  prisma: {
    bannedPhrase: {
      update: (a: unknown) => bannedUpdate(a),
      delete: (a: unknown) => bannedDelete(a),
    },
    coverageDistributionProfile: { delete: (a: unknown) => distDelete(a) },
    audienceMixProfile: { delete: (a: unknown) => mixDelete(a) },
    rssSource: { findUnique: (a: unknown) => rssFind(a), delete: (a: unknown) => rssDelete(a) },
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/server/content-gen/shared/activity-log", () => ({ logActivity: vi.fn() }));
vi.mock("../_auth", () => ({
  requireAdmin: () => requireAdminMock(),
  requireAdminWriteRateLimited: () => requireAdminMock(),
}));
vi.mock("../_settings", () => ({
  readContentGenConfig: vi.fn(),
  writeContentGenConfig: (...a: unknown[]) => writeConfig(...a),
}));

import { deleteBannedPhrase, toggleBannedPhrase } from "../banned-phrases";
import { updateBenefitGateConfig } from "../benefit-gate";
import { deleteAudienceMixProfile, deleteDistributionProfile } from "../distribution";
import { removeRssSourceFromDb } from "../rss-sources";

const REFUS = { ok: false, message: "Réservé aux administrateurs." };

describe("refus du rôle editor", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireAdminMock.mockResolvedValue({ userId: "u1", role: "editor" });
  });

  it("refuse sans rien écrire", async () => {
    expect(await updateBenefitGateConfig({ enabled: true, llmJudge: false, minScore: 70 })).toEqual(
      REFUS,
    );
    expect(await deleteBannedPhrase("p1")).toEqual(REFUS);
    expect(await toggleBannedPhrase("p1", false)).toEqual(REFUS);
    expect(await deleteDistributionProfile("slug")).toEqual(REFUS);
    expect(await deleteAudienceMixProfile("slug")).toEqual(REFUS);
    expect(await removeRssSourceFromDb("r1")).toEqual(REFUS);
    for (const m of [writeConfig, bannedUpdate, bannedDelete, distDelete, mixDelete, rssDelete]) {
      expect(m).not.toHaveBeenCalled();
    }
  });

  it("l'administrateur passe", async () => {
    requireAdminMock.mockResolvedValue({ userId: "u1", role: "admin" });
    rssFind.mockResolvedValue({ id: "r1" });
    expect(await deleteBannedPhrase("p1")).toEqual({ ok: true });
    expect(await toggleBannedPhrase("p1", false)).toEqual({ ok: true });
    expect(await removeRssSourceFromDb("r1")).toEqual({ ok: true });
    expect(await deleteDistributionProfile("slug")).toEqual({ ok: true });
  });
});
