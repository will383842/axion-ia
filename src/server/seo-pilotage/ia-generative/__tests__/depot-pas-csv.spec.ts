import { describe, expect, it, vi } from "vitest";

import { deciderDepotIa } from "../depot";
import { lireExportIa } from "../lecture-csv";

const prisma = () => ({
  contentGenConfig: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
});
const depot = (texte: string, p = prisma()) =>
  deciderDepotIa({
    role: "admin",
    source: "bing",
    texte,
    prisma: p as never,
    maintenant: new Date("2026-12-23T10:00:00Z"),
  });

describe("P-bing-7 : un fichier d'un autre format est refusé clairement", () => {
  it.each([
    ["classeur ou archive (.xlsx, .zip)", "PK\u0003\u0004[Content_Types].xml"],
    ["fichier binaire", "Date,Citations\n\u0000\u0000"],
    ["PDF", "%PDF-1.7\n"],
    ["page HTML", "  <!DOCTYPE html><html></html>"],
    ["JSON", '{"citations": 3}'],
  ])("%s : « pas un CSV », rien d'écrit", async (_nom, texte) => {
    expect(lireExportIa("bing", texte)).toEqual({ ok: false, raison: "pas_csv" });
    const p = prisma();
    expect(await depot(texte, p)).toBe("ia_pas_csv");
    expect(p.contentGenConfig.upsert).not.toHaveBeenCalled();
  });

  it("un vrai CSV reste accepté", async () => {
    expect(await depot("Date,Citations\n2026-12-01,3\n")).toBe("ia_deposee");
  });
});
