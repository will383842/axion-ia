import { beforeEach, describe, expect, it, vi } from "vitest";

const m = vi.hoisted(() => ({
  revalidatePath: vi.fn(),
  revalidateAndPurge: vi.fn(async (_c: string[], _r: unknown, _ctx: string) => ({
    cheminsRevalides: [],
    urlsPurgees: [],
    edgeConfigure: false,
    urlsEcartees: 0,
  })),
}));
vi.mock("next/cache", () => ({ revalidatePath: m.revalidatePath }));
vi.mock("@/server/cache/revalidate-and-purge", () => ({
  revalidateAndPurge: m.revalidateAndPurge,
}));
const hubs = vi.hoisted(() => ({
  cheminsHubDuMembre: vi.fn(async (_s: string) => [] as string[]),
  cheminsFichesDuMemeType: vi.fn(async (_s: string) => [] as string[]),
}));
vi.mock("../hubs-type-lecture", () => ({
  cheminsHubDuMembre: hubs.cheminsHubDuMembre,
  cheminsFichesDuMemeType: hubs.cheminsFichesDuMemeType,
}));

import { cheminsPublicsFiche } from "../chemins-publics";
import { revaliderFicheEquipe } from "../revalider";

const SEPT = [
  "/fr/equipe/camille",
  "/fr/equipe",
  "/fr",
  "/api/og/equipe/camille",
  "/fr/equipe/williams",
  "/sitemap/pages.xml",
  "/sitemaps/equipe.xml",
  "/sitemaps/images-equipe.xml",
  "/sitemap-index.xml",
  "/llms.txt",
  "/llms-full.txt",
  "/fr/devenir-commercial-ia",
];

beforeEach(() => m.revalidateAndPurge.mockClear());

describe("revaliderFicheEquipe", () => {
  it("passe exactement les douze chemins publics à revalidateAndPurge", async () => {
    await revaliderFicheEquipe("camille");
    expect(m.revalidateAndPurge).toHaveBeenCalledWith(SEPT, m.revalidatePath, "equipe");
  });

  it("départements vides hors de Google : publier ou retirer une fiche revalide le plan, drapeau allumé", async () => {
    vi.stubEnv("DEPARTEMENTS_VIDES_NOINDEX_ENABLED", "true");
    await revaliderFicheEquipe("camille");
    vi.unstubAllEnvs();
    expect(m.revalidateAndPurge.mock.calls[0]![0]).toContain("/sitemap/implantations.xml");
  });

  it("place les chemins supplémentaires en 6e position, juste après la page de Williams", async () => {
    await revaliderFicheEquipe("camille", ["/fr/implantations/auvergne-rhone-alpes"]);
    const chemins = m.revalidateAndPurge.mock.calls[0]![0] as string[];
    expect(chemins[3]).toBe("/api/og/equipe/camille");
    expect(chemins[4]).toBe("/fr/equipe/williams");
    expect(chemins[5]).toBe("/fr/implantations/auvergne-rhone-alpes");
  });

  it("F2 : le hub du type de la fiche passe en tête des chemins supplémentaires", async () => {
    hubs.cheminsHubDuMembre.mockResolvedValueOnce(["/fr/equipe/mise-en-relation"]);
    await revaliderFicheEquipe("camille", ["/fr/implantations/auvergne-rhone-alpes"]);
    const chemins = m.revalidateAndPurge.mock.calls[0]![0] as string[];
    expect(chemins.slice(0, 7)).toEqual([
      "/fr/equipe/camille",
      "/fr/equipe",
      "/fr",
      "/api/og/equipe/camille",
      "/fr/equipe/williams",
      "/fr/equipe/mise-en-relation",
      "/fr/implantations/auvergne-rhone-alpes",
    ]);
  });

  it("les fiches du même type ne sont JAMAIS dans le premier appel : photos et plan d'un retrait gardés", async () => {
    hubs.cheminsHubDuMembre.mockResolvedValueOnce(["/fr/equipe/mise-en-relation"]);
    const quarante = Array.from({ length: 40 }, (_, i) => `/fr/equipe/p${i}`);
    hubs.cheminsFichesDuMemeType.mockResolvedValueOnce(quarante);
    const photos = ["/api/og/equipe/camille", "/equipe/photo/camille-1024.avif"];
    await revaliderFicheEquipe("camille", photos);
    const premier = m.revalidateAndPurge.mock.calls[0]![0] as string[];
    expect(premier).toEqual(expect.arrayContaining([...photos, "/sitemaps/images-equipe.xml"]));
    expect(premier.some((c) => c.startsWith("/fr/equipe/p"))).toBe(false);
    // Ensuite les fiches du même type, par lots de 25 (purgerEdge coupe à 30) : 25 puis 15.
    expect(m.revalidateAndPurge).toHaveBeenCalledTimes(3);
    expect(m.revalidateAndPurge.mock.calls[1]![0]).toEqual(quarante.slice(0, 25));
    expect(m.revalidateAndPurge.mock.calls[2]![0]).toEqual(quarante.slice(25));
    expect(m.revalidateAndPurge.mock.calls[1]![2]).toBe("equipe-meme-type");
    expect(m.revalidateAndPurge.mock.calls[2]![2]).toBe("equipe-meme-type");
  });

  it("sans fiche du même type à revalider : un seul appel", async () => {
    await revaliderFicheEquipe("camille");
    expect(m.revalidateAndPurge).toHaveBeenCalledTimes(1);
  });

  it("rend une promesse", () => {
    expect(revaliderFicheEquipe("camille")).toBeInstanceOf(Promise);
  });
});

describe("cheminsPublicsFiche", () => {
  it("rend la liste dans l'ordre, sans doublon, sans /sitemap.xml", () => {
    expect(cheminsPublicsFiche("camille")).toEqual(SEPT);
    expect(cheminsPublicsFiche("camille", ["/fr/equipe", "/x"])).toEqual([
      "/fr/equipe/camille",
      "/fr/equipe",
      "/fr",
      "/api/og/equipe/camille",
      "/fr/equipe/williams",
      "/x",
      "/sitemap/pages.xml",
      "/sitemaps/equipe.xml",
      "/sitemaps/images-equipe.xml",
      "/sitemap-index.xml",
      "/llms.txt",
      "/llms-full.txt",
      "/fr/devenir-commercial-ia",
    ]);
    expect(cheminsPublicsFiche("camille")).not.toContain("/sitemap.xml");
  });
});

describe("cheminsMediasFiche (audit ZA D2)", () => {
  it("image de partage + douze adresses de photo (actuelles puis anciennes) ; sans photo, l'image de partage seule", async () => {
    const { cheminsMediasFiche } = await import("../chemins-publics");
    expect(cheminsMediasFiche("camille", null)).toEqual(["/api/og/equipe/camille"]);
    const l = cheminsMediasFiche("camille", { jeton: "abcdef0123456789", accord: "f" });
    expect(l).toHaveLength(13);
    expect(l[1]).toBe("/equipe/photo/camille-collaboratrice-axion-ia-abcdef01-l2-1024.avif");
    expect(l[6]).toBe("/equipe/photo/camille-collaboratrice-axion-ia-abcdef01-l2-256.webp");
  });
});
