// @vitest-environment node
/** « Voir anomalies (N) » ouvre les N ouvertes ; les résolues ne viennent que sur demande. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const listAnomalies = vi.hoisted(() => vi.fn());
vi.mock("@/auth", () => ({ auth: async () => ({ user: { id: "u" } }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/server/actions/site-explorer/site-routes", () => ({
  listAnomalies,
  resolveAnomaly: vi.fn(),
}));
vi.mock("@/components/admin/ui", () => ({ AdminPagination: () => null }));

import Page from "@/app/[locale]/(admin)/[adminPrefix]/site-explorer/anomalies/page";

const ouvrir = (sp: Record<string, string>) =>
  Page({
    params: Promise.resolve({ locale: "fr", adminPrefix: "x" }),
    searchParams: Promise.resolve(sp),
  });

beforeEach(() => {
  listAnomalies.mockReset().mockResolvedValue({ anomalies: [], total: 0 });
});

describe("liste des anomalies", () => {
  it.each([
    [{}, false],
    [{ severity: "high" }, false],
    [{ page: "2" }, false],
    [{ resolved: "false" }, false],
    [{ resolved: "true" }, true],
  ])("%j → resolved = %s", async (sp, resolved) => {
    await ouvrir(sp);
    expect(listAnomalies.mock.calls[0]![0].resolved).toBe(resolved);
  });
});
