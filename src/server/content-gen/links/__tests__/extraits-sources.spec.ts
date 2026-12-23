import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const lignes = vi.hoisted(() => [] as Array<{ key: string; value: unknown }>);
const upsert = vi.hoisted(() => vi.fn());
vi.mock("@/lib/prisma", () => ({
  prisma: { contentGenConfig: { findMany: async () => lignes, upsert } },
}));

import {
  attendreExtraits,
  extraitDe,
  nettoyerTexte,
  redirectionHorsPage,
  ressembleAPageDeBlocage,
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

describe("robustesse de rafraichirExtraits (a)", () => {
  const liens = Array.from({ length: 12 }, (_, i) => ({
    id: `s${i}`,
    url: `https://www.insee.fr/${i}`,
  }));
  const deps = { resoudre, requeter: async () => page(`<p>${CHIFFREE}</p>`) };

  it("une écriture en échec ne perd ni le bilan ni la file", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    upsert.mockRejectedValueOnce(new Error("base"));
    const bilan = await rafraichirExtraits(deps, liens);
    expect(bilan).toEqual({ lus: 11, total: 12, erreurs: 1 });
    expect(upsert).toHaveBeenCalledTimes(12);
    warn.mockRestore();
  });
  it("retire les caractères nuls et les demi-codes isolés", async () => {
    expect(nettoyerTexte("a\u0000b\ud800c\udc00d😀")).toBe("abcd😀");
    const sale = CHIFFREE.replace("outil", "outil&#0;&#xd800;");
    await rafraichirExtraits({ resoudre, requeter: async () => page(`<p>${sale}</p>`) }, [
      { id: "s1", url: "https://www.insee.fr/a" },
    ]);
    expect(upsert.mock.calls[0]![0].create.value.extrait).toBe(CHIFFREE);
  });
});

describe("pages qui ne comptent pas comme lues (c)", () => {
  const depart = "https://www.insee.fr/fr/statistiques/1";
  const redirige = (vers: string) =>
    lireExtrait(depart, {
      resoudre,
      requeter: async (u) =>
        u === depart
          ? new Response(null, { status: 301, headers: { location: vers } })
          : page(`<p>${CHIFFREE}</p>`),
    });

  it("autre domaine ou retour à la racine : refusé ; même domaine : lu", async () => {
    expect(await redirige("https://exemple.org/fr/statistiques/1")).toBeNull();
    expect(await redirige("https://www.insee.fr/")).toBeNull();
    expect(await redirige("https://insee.fr/fr/statistiques/2")).toBe(CHIFFREE);
  });
  it("gouv.fr est un suffixe, pas un domaine", () => {
    expect(redirectionHorsPage("https://a.gouv.fr/x", "https://b.gouv.fr/x")).toBe(true);
    expect(redirectionHorsPage("https://www.a.gouv.fr/x", "https://d.a.gouv.fr/y")).toBe(false);
    expect(redirectionHorsPage("https://insee.fr/", "https://www.insee.fr/")).toBe(false);
  });
  it.each([
    "Nous utilisons des cookies pour mesurer l'audience de ce site.",
    "Vous pouvez accepter ou refuser les cookies à tout moment.",
    "Veuillez résoudre le captcha pour continuer votre navigation.",
    "Activez JavaScript pour afficher le contenu de cette page.",
    "Verifying you are human. This may take a few seconds.",
    "Access denied: you do not have permission to view this page.",
  ])("page de blocage : %s", async (phrase) => {
    expect(ressembleAPageDeBlocage(phrase)).toBe(true);
    expect(await lire(page(`<p>${phrase}</p>`))).toBeNull();
  });
  it("un texte ordinaire qui parle de cookies n'est pas un blocage", () => {
    expect(ressembleAPageDeBlocage("La CNIL publie des règles sur les cookies.")).toBe(false);
    expect(ressembleAPageDeBlocage(CHIFFREE)).toBe(false);
  });
});

describe("attendreExtraits (d)", () => {
  const ligne = () => ({
    key: "extrait_source_s1",
    value: { url: "https://x.fr", extrait: CHIFFREE, luLe: new Date().toISOString() },
  });
  it("éteint : 0, sans lecture ni avertissement", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    lignes.push(ligne());
    expect(await attendreExtraits({})).toBe(0);
    expect(extraitDe("s1")).toBeNull();
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
  it("allumé : attend le cache ; avertit s'il n'y a aucune source lue", async () => {
    const allume = { CONTENU_SOURCES_AVEC_EXTRAIT: "true" };
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await attendreExtraits(allume)).toBe(0);
    expect(warn).toHaveBeenCalledWith(expect.stringContaining("0 source lue"));
    viderCacheExtraits();
    warn.mockClear();
    lignes.push(ligne());
    expect(await attendreExtraits(allume)).toBe(1);
    expect(warn).not.toHaveBeenCalled();
    warn.mockRestore();
  });
});
