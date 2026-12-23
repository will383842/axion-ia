/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
const lecture = vi.hoisted(() => ({ liste: vi.fn(), indexables: vi.fn(async () => true) }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({
  listFichesProvisoires: lecture.liste,
  generiquesIndexables: lecture.indexables,
}));

import { SITE_URL } from "@/lib/seo";
import { GET } from "../route";

describe("plan du site équipe : pages génériques", () => {
  it("la page générique figure au plan, avec une adresse propre et un lastmod", async () => {
    lecture.liste.mockResolvedValue([
      {
        slug: "alix",
        prenom: "Alix",
        departementCode: "85",
        ville: null,
        signeAt: new Date("2026-11-15T10:00:00Z"),
        provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
      },
    ]);
    const xml = await (await GET()).text();
    expect(xml).toContain(`<loc>${SITE_URL}/fr/equipe/alix</loc>`);
    // Mise en ligne avant la révision du gabarit (PR 4402) : la révision.
    expect(xml).toContain("<lastmod>2026-12-22T05:01:45.000Z</lastmod>");
  });
  it("coupe-circuit « Retirer les pages génériques de Google » actionné : hors du plan, le reste est servi", async () => {
    lecture.indexables.mockResolvedValueOnce(false);
    lecture.liste.mockResolvedValue([
      {
        slug: "alix",
        prenom: "Alix",
        departementCode: "85",
        ville: null,
        signeAt: new Date("2026-11-15T10:00:00Z"),
        provisoireEnLigneAt: new Date("2026-12-01T10:00:00Z"),
      },
    ]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/fr/equipe/alix");
    expect(xml).toContain("/fr/equipe/williams");
  });
  it("interrupteur éteint (liste vide) : aucune page générique", async () => {
    lecture.liste.mockResolvedValue([]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/fr/equipe/alix");
    expect(xml).toContain("/fr/equipe/williams");
  });
  it("lecture des pages génériques en erreur : le reste du plan est servi", async () => {
    lecture.liste.mockRejectedValue(new Error("lecture impossible"));
    const rep = await GET();
    expect(rep.status).toBe(200);
    const xml = await rep.text();
    expect(xml).toContain("/fr/equipe/williams");
    expect(xml).not.toContain("/fr/equipe/alix");
  });
});
