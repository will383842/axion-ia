import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const revalidatePathMock = vi.fn();
const revalidateTagMock = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePathMock(...a),
  revalidateTag: (...a: unknown[]) => revalidateTagMock(...a),
}));
vi.mock("../collaborateurs", () => ({
  listPublishedMembers: vi.fn(async () => [
    { category: "conseiller", departmentCode: "44", citySlug: "nantes", afficherVille: true },
  ]),
}));
vi.mock("../hubs-type-lecture", () => ({
  cheminsHubDeCategorie: vi.fn(async () => ["/fr/equipe/conseillers"]),
  cheminsHubDuMembre: vi.fn(async () => []),
}));

import { MAX_URLS_PAR_PURGE } from "@/server/cache/revalidate-and-purge";
import { listPublishedMembers } from "../collaborateurs";
import { revaliderPagesEquipeApresMiseEnLigne } from "../revalider";

describe("revaliderPagesEquipeApresMiseEnLigne", () => {
  beforeEach(() => vi.clearAllMocks());
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("revalide la liste, les hubs de type, les zones et expire la carte", async () => {
    const r = await revaliderPagesEquipeApresMiseEnLigne();
    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    expect(chemins).toContain("/fr/equipe");
    expect(chemins).toContain("/fr/equipe/conseillers");
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire");
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire/departement/44");
    // Départements limitrophes d'un département à moins de 3 collaborateurs : pas laissés vides.
    expect(chemins).toContain("/fr/implantations/pays-de-la-loire/departement/85");
    expect(new Set(chemins).size).toBe(chemins.length);
    expect(r.cheminsRevalides).toEqual(chemins);
    expect(revalidateTagMock).toHaveBeenCalledWith("carte-collaborateurs", expect.anything());
  });

  it("lecture de la base en échec : aucune étiquette expirée, l'erreur remonte", async () => {
    const panne = new Error("base en panne");
    vi.mocked(listPublishedMembers).mockRejectedValueOnce(panne);
    await expect(revaliderPagesEquipeApresMiseEnLigne()).rejects.toBe(panne);
    expect(revalidateTagMock).not.toHaveBeenCalled();
    expect(revalidatePathMock).not.toHaveBeenCalled();
  });

  it("lecture réussie : l'étiquette est expirée, après la lecture", async () => {
    await revaliderPagesEquipeApresMiseEnLigne();
    expect(revalidateTagMock).toHaveBeenCalledWith("carte-collaborateurs", expect.anything());
    expect(vi.mocked(listPublishedMembers).mock.invocationCallOrder[0]!).toBeLessThan(
      revalidateTagMock.mock.invocationCallOrder[0]!,
    );
  });

  it("les plans du site sont dans les 30 PREMIERS chemins (le plafond de purge coupe la fin)", async () => {
    await revaliderPagesEquipeApresMiseEnLigne();
    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    // Garde : la liste complète dépasse bien le plafond, sinon le test ne prouverait rien.
    expect(chemins.length).toBeGreaterThan(MAX_URLS_PAR_PURGE);
    const premiers = chemins.slice(0, MAX_URLS_PAR_PURGE);
    for (const plan of [
      "/sitemap/pages.xml",
      "/sitemaps/equipe.xml",
      "/sitemaps/images-equipe.xml",
      "/sitemap-index.xml",
    ]) {
      expect(premiers).toContain(plan);
    }
  });

  it("départements vides hors de Google : le plan des implantations n'est revalidé que drapeau allumé", async () => {
    await revaliderPagesEquipeApresMiseEnLigne();
    expect(revalidatePathMock.mock.calls.map((c) => c[0])).not.toContain(
      "/sitemap/implantations.xml",
    );
    revalidatePathMock.mockClear();
    vi.stubEnv("DEPARTEMENTS_VIDES_NOINDEX_ENABLED", "true");
    await revaliderPagesEquipeApresMiseEnLigne();
    expect(revalidatePathMock.mock.calls.map((c) => c[0]).slice(0, MAX_URLS_PAR_PURGE)).toContain(
      "/sitemap/implantations.xml",
    );
  });

  it("la page « Rejoindre » (carte des régions avec prénoms et liens) est revalidée et purgée", async () => {
    await revaliderPagesEquipeApresMiseEnLigne();
    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    expect(chemins.slice(0, MAX_URLS_PAR_PURGE)).toContain("/fr/devenir-commercial-ia");
  });

  it("l'accueil et la Journée IA (carte de France) sont revalidés à l'origine ET purgés chez Cloudflare", async () => {
    vi.stubEnv("CLOUDFLARE_API_TOKEN", "jeton-de-test");
    vi.stubEnv("CLOUDFLARE_ZONE_ID", "zone-de-test");
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://axion-ia.com");
    const fetchMock = vi.fn(async (_url: string, _init: RequestInit) => new Response("{}"));
    vi.stubGlobal("fetch", fetchMock);

    const r = await revaliderPagesEquipeApresMiseEnLigne();

    const chemins = revalidatePathMock.mock.calls.map((c) => c[0]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const { files } = JSON.parse(String(fetchMock.mock.calls[0]?.[1].body)) as { files: string[] };
    for (const chemin of ["/fr", "/fr/journee-ia"]) {
      expect(chemins).toContain(chemin);
      // Purgés pour de bon, donc avant la coupe des 30 adresses.
      expect(files).toContain(`https://axion-ia.com${chemin}`);
      expect(r.urlsPurgees).toContain(`https://axion-ia.com${chemin}`);
    }
  });
});
