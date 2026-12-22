/**
 * @vitest-environment node
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/equipe/collaborateurs", () => ({ listPublishedMembers: async () => [] }));
const lecture = vi.hoisted(() => ({ liste: vi.fn() }));
vi.mock("@/lib/equipe/provisoire-lecture", () => ({ listFichesProvisoires: lecture.liste }));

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
    expect(xml).toContain("<lastmod>2026-12-01T10:00:00.000Z</lastmod>");
  });
  it("interrupteur éteint (liste vide) : aucune page générique", async () => {
    lecture.liste.mockResolvedValue([]);
    const xml = await (await GET()).text();
    expect(xml).not.toContain("/fr/equipe/alix");
    expect(xml).toContain("/fr/equipe/williams");
  });
});
