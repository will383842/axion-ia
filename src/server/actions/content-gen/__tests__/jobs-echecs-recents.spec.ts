/** Le compteur des jobs en échec et la liste ouverte par sa notification suivent la même règle. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), aggregate: vi.fn() }));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    contentGenJob: { findMany: m.findMany, count: m.count, aggregate: m.aggregate },
  },
}));
vi.mock("../_auth", () => ({
  requireAdmin: async () => ({ userId: "u", email: "a@b.c", role: "admin" }),
  requireSuperAdmin: async () => ({ userId: "u", email: "a@b.c", role: "super_admin" }),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));

import { getDateDernierEchec, getFailedJobsCount, listJobs } from "../jobs";
import { lireFiltresJobs } from "@/server/content-gen/shared/lire-filtres-jobs";

type Appel = { where: Record<string, unknown> };

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-12-25T12:00:00Z"));
  m.findMany.mockReset().mockResolvedValue([]);
  m.count.mockReset().mockResolvedValue(0);
});
afterEach(() => vi.useRealTimers());

describe("échecs récents : compteur et liste", () => {
  it("le lien de la notification ouvre la liste filtrée par la règle du compteur", async () => {
    const layout = readFileSync(
      join(process.cwd(), "src/app/[locale]/(admin)/[adminPrefix]/layout.tsx"),
      "utf8",
    );
    // La cloche mène à la section « En panne » ; la liste contrôlée est celle que cette section lit.
    expect(layout).toMatch(
      /id: "failed_jobs",\s*href: lienConsole\(adminPrefix, "relire", undefined, "en-panne"\)/,
    );
    const section = readFileSync(
      join(process.cwd(), "src/features/console-contenus/relire/panne.ts"),
      "utf8",
    );
    expect(section).toContain("listJobs({ echecsRecents: true");
    const { filtres } = lireFiltresJobs({ echecs: "recents" });

    await getFailedJobsCount();
    const compteur = (m.count.mock.calls[0]![0] as Appel).where;
    await listJobs(filtres);
    const liste = (m.findMany.mock.calls[0]![0] as Appel).where;

    expect(liste).toEqual({ AND: [compteur] });
    expect(compteur).not.toHaveProperty("updatedAt");
  });

  it("sans ce paramètre, la liste complète reste consultable", async () => {
    await listJobs({ status: "failed" });
    expect((m.findMany.mock.calls[0]![0] as Appel).where).toEqual({ status: "failed" });
  });
});

describe("date du dernier échec", () => {
  it("retient la date la plus tardive des échecs comptés, jamais updatedAt", async () => {
    m.aggregate.mockResolvedValue({
      _max: {
        completedAt: new Date("2026-12-20T08:00:00Z"),
        startedAt: new Date("2026-12-22T08:00:00Z"),
        createdAt: new Date("2026-12-21T08:00:00Z"),
      },
    });
    await getFailedJobsCount();
    expect(await getDateDernierEchec()).toEqual(new Date("2026-12-22T08:00:00Z"));
    const appel = m.aggregate.mock.calls[0]![0] as Appel & { _max: Record<string, unknown> };
    expect(appel.where).toEqual((m.count.mock.calls[0]![0] as Appel).where);
    expect(appel._max).not.toHaveProperty("updatedAt");
  });

  it("aucun échec : pas de date", async () => {
    m.aggregate.mockResolvedValue({
      _max: { completedAt: null, startedAt: null, createdAt: null },
    });
    expect(await getDateDernierEchec()).toBeNull();
  });
});
