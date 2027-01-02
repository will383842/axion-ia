// « Rien ne bloque » ne se dit pas d'une fiche qu'« Approuver » refuse ; une lecture en panne
// n'efface pas un refus déjà connu.
import { beforeEach, describe, expect, it, vi } from "vitest";

const { findUnique, config, porte } = vi.hoisted(() => ({
  findUnique: vi.fn(),
  config: vi.fn(),
  porte: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({ prisma: { reviewQueue: { findUnique } } }));
vi.mock("@/server/content-gen/config-store", () => ({ readContentGenConfigDirect: config }));
vi.mock("@/server/content-gen/faits-dementis", () => ({ refusFaitDementi: async () => null }));
vi.mock("@/server/content-gen/porte-qualite-a-blanc-io", () => ({ porteABlancPourFiche: porte }));

import { lireBlocages } from "../contexte-blocage";
import { pointsEnDoute } from "../points-en-doute";

const SORTIE = { title: "T", bodyHtml: "<p>Texte neutre.</p>" };
const points = async () =>
  pointsEnDoute("blog_from_title", SORTIE, null, await lireBlocages("rev-1"));

beforeEach(() => {
  porte.mockReset().mockResolvedValue({ retenue: false });
  config.mockReset().mockResolvedValue({});
  findUnique.mockReset().mockResolvedValue({ job: { qualityScore: 99, status: "done" } });
});

describe("état du job", () => {
  it.each([
    ["quarantined_critical", /quarantaine/],
    ["quality_improving", /réécriture/],
    ["queued", /réécriture/],
  ])("%s : bloquant", async (status, attendu) => {
    findUnique.mockResolvedValue({ job: { qualityScore: 99, status } });
    const p = await points();
    expect(p).toHaveLength(1);
    expect(p[0]!.groupe).toBe("bloque");
    expect(p[0]!.motif).toMatch(attendu);
  });

  it("job terminé : rien", async () => {
    expect(await points()).toEqual([]);
  });
});

describe("seuil illisible", () => {
  it("le refus de la porte reste, et l'avertissement s'ajoute", async () => {
    porte.mockResolvedValue({ retenue: true, ids: ["B07"], message: "x" });
    config.mockRejectedValue(new Error("base"));
    const p = await points();
    expect(p.map((x) => x.groupe)).toEqual(["bloque", "inconnu"]);
    expect(p[1]!.motif).toContain("n'a pas pu être lue");
  });
});
