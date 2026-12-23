import { describe, expect, it, vi } from "vitest";
import { lireResumeEnrichis } from "../enrichis-google";

describe("résumé des résultats enrichis", () => {
  it("la base rend une ligne par motif : un type importé il y a longtemps ne disparaît pas", async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    await lireResumeEnrichis({ seoMotifJour: { findMany } } as never);
    expect(findMany.mock.calls[0]![0]).toMatchObject({ distinct: ["motif"] });
  });
});
