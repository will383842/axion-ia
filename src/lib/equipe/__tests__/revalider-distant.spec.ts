import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../hubs-type-lecture", () => ({
  cheminsFichesDuMemeType: vi.fn(async () => [] as string[]),
  cheminsHubDuMembre: vi.fn(async (slug: string) =>
    slug === "camille-hub" ? ["/fr/equipe/mise-en-relation"] : [],
  ),
}));

import { revaliderCheminsDepuisLeWorker, revaliderFicheDepuisLeWorker } from "../revalider-distant";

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

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://exemple.test");
  vi.stubEnv("REVALIDATE_SECRET", "secret-de-test");
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("revaliderFicheDepuisLeWorker", () => {
  it("poste les douze chemins avec l'en-tête secret", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    expect(await revaliderFicheDepuisLeWorker("camille")).toBe(true);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://exemple.test/api/internal/revalidate");
    expect(init.method).toBe("POST");
    expect(init.headers["X-Revalidate-Secret"]).toBe("secret-de-test");
    expect(JSON.parse(init.body)).toEqual({ paths: SEPT, tags: ["carte-collaborateurs"] });
  });

  it("le retrait par le worker revalide l'accueil et expire l'étiquette de la carte", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await revaliderFicheDepuisLeWorker("camille");
    const corps = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(corps.paths).toContain("/fr");
    expect(corps.paths.indexOf("/fr")).toBeLessThan(corps.paths.indexOf("/api/og/equipe/camille"));
    expect(corps.tags).toEqual(["carte-collaborateurs"]);
  });

  it("le retrait par le worker met à jour la page de Williams, avant les extras", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await revaliderFicheDepuisLeWorker("camille");
    const { paths } = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(paths).toContain("/fr/equipe/williams");
    expect(paths.indexOf("/fr/equipe/williams")).toBeLessThan(paths.indexOf("/sitemap/pages.xml"));
  });

  it("F2 : le hub du type de la fiche fait partie des chemins purgés par le worker", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    await revaliderFicheDepuisLeWorker("camille-hub");
    const { paths } = JSON.parse(fetchMock.mock.calls[0]![1].body);
    expect(paths).toContain("/fr/equipe/mise-en-relation");
  });

  it("secret absent : false, aucun appel", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect(await revaliderFicheDepuisLeWorker("camille")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("URL absente : false, aucun appel", async () => {
    vi.stubEnv("NEXT_PUBLIC_SITE_URL", "");
    expect(await revaliderFicheDepuisLeWorker("camille")).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("erreur réseau : false, aucune exception, slug absent du journal", async () => {
    fetchMock.mockRejectedValue(new Error("réseau"));
    expect(await revaliderFicheDepuisLeWorker("camille")).toBe(false);
    const journal = (console.error as unknown as ReturnType<typeof vi.fn>).mock.calls
      .flat()
      .join(" ");
    expect(journal).toContain("equipe_revalidation_distante_echec");
    expect(journal).not.toContain("camille");
  });

  it("réponse non ok : false", async () => {
    fetchMock.mockResolvedValue({ ok: false, status: 500 });
    expect(await revaliderFicheDepuisLeWorker("camille")).toBe(false);
  });

  it("le fichier source n'importe ni next/cache ni server-only et ne nomme pas le module isolé", () => {
    const src = readFileSync(join(__dirname, "..", "revalider-distant.ts"), "utf8");
    expect(src).not.toContain("content" + "-gen");
    expect(src).not.toMatch(/next\/cache|server-only/);
  });
});

describe("revaliderCheminsDepuisLeWorker (D6)", () => {
  it("lots de 25 chemins au plus, sans doublon, étiquette de la carte à chaque lot", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    const chemins = [
      "/fr/equipe",
      "/fr/equipe",
      ...Array.from({ length: 30 }, (_, i) => `/fr/equipe/p${i}`),
    ];
    expect(await revaliderCheminsDepuisLeWorker(chemins)).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const lots = fetchMock.mock.calls.map((c) => JSON.parse(c[1].body));
    expect(lots[0].paths).toHaveLength(25);
    expect(lots[1].paths).toHaveLength(6);
    expect(lots.every((l) => l.tags[0] === "carte-collaborateurs")).toBe(true);
  });

  it("aucun chemin : l'étiquette de la carte est quand même expirée", async () => {
    fetchMock.mockResolvedValue({ ok: true });
    expect(await revaliderCheminsDepuisLeWorker([])).toBe(true);
    expect(JSON.parse(fetchMock.mock.calls[0]![1].body)).toEqual({
      paths: [],
      tags: ["carte-collaborateurs"],
    });
  });

  it("un lot en échec : false, les autres lots partent quand même", async () => {
    fetchMock.mockResolvedValueOnce({ ok: false, status: 500 }).mockResolvedValue({ ok: true });
    const chemins = Array.from({ length: 30 }, (_, i) => `/fr/equipe/p${i}`);
    expect(await revaliderCheminsDepuisLeWorker(chemins)).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("secret absent : false, aucun appel", async () => {
    vi.stubEnv("REVALIDATE_SECRET", "");
    expect(await revaliderCheminsDepuisLeWorker(["/fr/equipe"])).toBe(false);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
