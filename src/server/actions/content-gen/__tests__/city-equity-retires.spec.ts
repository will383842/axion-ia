/** Matrice villes × types : les contenus retirés comptent toujours comme écrits. */
import { describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({ groupBy: vi.fn(async (_a: { where: unknown }) => []) }));

vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenJob: { groupBy: h.groupBy }, city: { findMany: async () => [] } },
}));
vi.mock("../_auth", () => ({ requireAdmin: async () => ({ userId: "u", role: "admin" }) }));

import { OU_RETIRE_JAMAIS_PUBLIE } from "@/server/content-gen/publication/retrait-marque";
import { getCityContentEquityMatrix, getContentTypeEquitySummary } from "../city-equity";

const attendu = { OR: [{ status: { not: "cancelled" } }, OU_RETIRE_JAMAIS_PUBLIE] };

describe("équité des villes", () => {
  it("matrice et résumé par type comptent les tâches retirées", async () => {
    await getCityContentEquityMatrix();
    expect(h.groupBy.mock.calls[0]![0].where).toMatchObject(attendu);
    h.groupBy.mockClear();
    await getContentTypeEquitySummary();
    expect(h.groupBy.mock.calls[0]![0].where).toMatchObject(attendu);
  });
});
