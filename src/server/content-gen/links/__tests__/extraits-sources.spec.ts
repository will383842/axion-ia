import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lignes = vi.hoisted(() => [] as Array<{ key: string; value: unknown }>);
const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenConfig: { findMany: async () => lignes, upsert } },
}));

import {
  extraitDe,
  hydraterExtraits,
  lireExtrait,
  rafraichirExtraits,
  sourcesAvecExtraitActif,
  viderCacheExtraits,
} from "../extraits-sources";

const resoudre = async () => ["93.184.216.34"];
const page = (corps: string, type = "text/html; charset=utf-8") =>
  new Response(corps, { status: 200, headers: { "content-type": type } });
const lire = (r: Response) =>
  lireExtrait("https://www.insee.fr/a", { resoudre, requeter: async () => r });

const PHRASE = "Cette page décrit l'usage des outils numériques dans les petites entreprises.";
const CHIFFREE = "En 2025, 33 % des entreprises de dix salariés utilisent un outil de ce type.";

beforeEach(() => {
  lignes.length = 0;
  upsert.mockClear();
  viderCacheExtraits();
});
afterEach(() => vi.useRealTimers());

describe("sourcesAvecExtraitActif", () => {
  it("seul le mot true exact allume", () => {
    expect(sourcesAvecExtraitActif({ CONTENU_SOURCES_AVEC_EXTRAIT: "true" })).toBe(true);
    for (const v of ["TRUE", "1", " true", "", undefined]) {
      expect(sourcesAvecExtraitActif({ CONTENU_SOURCES_AVEC_EXTRAIT: v })).toBe(false);
    }
  });
});

describe("lireExtrait", () => {
  it("rend les phrases chiffrées d'abord, sans script ni menu", async () => {
    const e = await lire(
      page(`<nav><p>Menu de navigation du site institutionnel complet.</p></nav>
        <script>var x = 1;</script><p>${PHRASE}</p><p>${CHIFFREE}</p>`),
    );
    expect(e).toBe(`${CHIFFREE} ${PHRASE}`);
  });
  it("borne à 8 phrases et 1 500 caractères", async () => {
    const e = await lire(
      page(
        Array.from({ length: 30 }, () => `<p>${CHIFFREE}</p><p>${PHRASE.repeat(1)}</p>`).join(""),
      ),
    );
    expect(e!.length).toBeLessThanOrEqual(1500);
    expect(e!.split(/(?<=\.)\s+/).length).toBeLessThanOrEqual(8);
  });
  it("page trop grosse : pas d'extrait", async () => {
    expect(await lire(page(`<p>${CHIFFREE}</p>${"a".repeat(600 * 1024)}`))).toBeNull();
  });
  it("délai dépassé : pas d'extrait", async () => {
    const e = await lireExtrait("https://www.insee.fr/a", {
      resoudre,
      delaiMs: 20,
      requeter: (_u, signal) =>
        new Promise((_ok, ko) => signal.addEventListener("abort", () => ko(new Error("délai")))),
    });
    expect(e).toBeNull();
  });
  it("PDF, page vide ou en erreur : pas d'extrait", async () => {
    expect(await lire(page(`<p>${CHIFFREE}</p>`, "application/pdf"))).toBeNull();
    expect(await lire(page("<html><body></body></html>"))).toBeNull();
    expect(await lire(new Response("x", { status: 404 }))).toBeNull();
  });
  it("refuse http sans requête", async () => {
    const requeter = vi.fn();
    expect(await lireExtrait("http://www.insee.fr/a", { resoudre, requeter })).toBeNull();
    expect(requeter).not.toHaveBeenCalled();
  });
});

describe("rafraichirExtraits / hydraterExtraits / extraitDe", () => {
  it("écrit la clé extrait_source_<id>", async () => {
    await rafraichirExtraits({ resoudre, requeter: async () => page(`<p>${CHIFFREE}</p>`) }, [
      { id: "s1", url: "https://www.insee.fr/a" },
    ]);
    expect(upsert).toHaveBeenCalledTimes(1);
    const arg = upsert.mock.calls[0]![0];
    expect(arg.where).toEqual({ key: "extrait_source_s1" });
    expect(arg.create.value).toMatchObject({ url: "https://www.insee.fr/a", extrait: CHIFFREE });
    expect(arg.create.value.empreinte).toMatch(/^[0-9a-f]{64}$/);
    expect(extraitDe("s1")).toBe(CHIFFREE);
  });
  it("ignore un extrait de plus de 90 jours", async () => {
    const il_y_a = (j: number) => new Date(Date.now() - j * 86_400_000).toISOString();
    const valeur = (j: number) => ({ url: "https://x.fr", extrait: CHIFFREE, luLe: il_y_a(j) });
    lignes.push({ key: "extrait_source_neuf", value: valeur(89) });
    lignes.push({ key: "extrait_source_vieux", value: valeur(91) });
    await hydraterExtraits();
    expect(extraitDe("neuf")).toBe(CHIFFREE);
    expect(extraitDe("vieux")).toBeNull();
    expect(extraitDe("absent")).toBeNull();
  });
});
