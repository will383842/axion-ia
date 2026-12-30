import { describe, it, expect, vi } from "vitest";

const chercher = vi.fn();
vi.mock("../select-hero-image", () => ({ selectHeroImage: (e: unknown) => chercher(e) }));

import { photoALaPublication } from "../photo-a-la-publication";

const HERO = {
  source: "unsplash",
  url: "https://images.unsplash.com/photo-z-hh",
  alt: "Bureau",
  assetId: null,
  photographerName: "Jane",
  photographerUrl: "https://unsplash.com/@jane",
};
const E = { jobId: "j", contentType: "blog_from_title", motCle: "marge", titre: "Ma marge" };

describe("photo à la publication", () => {
  it("cherche une photo et rend un alt en français", async () => {
    chercher.mockResolvedValueOnce(HERO);
    const r = await photoALaPublication(E);
    expect(r?.url).toBe(HERO.url);
    expect(r?.photographerName).toBe("Jane");
    expect(r?.alt).toContain("Ma marge");
  });

  it("rien trouvé ou erreur : null, jamais de levée", async () => {
    chercher.mockResolvedValueOnce(null);
    expect(await photoALaPublication(E)).toBeNull();
    chercher.mockRejectedValueOnce(new Error("réseau"));
    expect(await photoALaPublication(E)).toBeNull();
  });
});
