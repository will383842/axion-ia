/**
 * R3 : poids des pages par gabarit (HTML décompressé, position de `</head>`, compression, Vary,
 * Content-Type), mesuré sur les pages DÉJÀ lues par le contrôle après mise en ligne.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { controler, evaluerPoids, executer } from "../../../scripts/deploy/controle-gabarits.mjs";

const S = "https://axion-ia.com";
const BONS = {
  "content-type": "text/html; charset=utf-8",
  "content-encoding": "br",
  vary: "RSC, Accept-Encoding",
};
const page = (tete: number, total: number, entetes: Record<string, string> = BONS) => {
  const debut = `<head>${"a".repeat(tete - "<head></head>".length)}</head>`;
  return new Response(debut + "b".repeat(total - debut.length), { headers: entetes });
};
const relever = async (reponses: Record<string, () => Response>) => {
  const f = vi.fn<typeof fetch>(async (u) => {
    const r = reponses[new URL(String(u)).pathname];
    if (!r) throw new Error("injoignable");
    return r();
  });
  const poids = {};
  await controler(
    Object.keys(reponses).map((c) => S + c),
    { fetchImpl: f, poids, pauseMs: 0 },
  );
  return { poids: poids as Record<string, Record<string, number | null>>, appels: f.mock.calls };
};

describe("relevé du poids", () => {
  it("garde le maximum par gabarit, en octets, sans requête de plus", async () => {
    const { poids, appels } = await relever({
      "/fr/blog/a": () => page(1000, 5000),
      "/fr/blog/b": () => page(2000, 4000),
    });
    expect(appels).toHaveLength(2);
    expect(poids["blog/*"]).toEqual({
      mesurees: 2,
      nonMesurees: 0,
      htmlMax: 5000,
      teteMax: 2000,
      sansCompression: 0,
      sansVary: 0,
      mauvaisType: 0,
    });
  });

  it("une page injoignable ou en erreur est « non mesurée », jamais bonne", async () => {
    const { poids } = await relever({
      "/fr/audit": () => new Response("x", { status: 500 }),
    });
    expect(poids["audit"]).toMatchObject({ mesurees: 0, nonMesurees: 1, htmlMax: null });
    expect(evaluerPoids(poids)).toEqual([
      { gabarit: "audit", mesure: "non_mesure", niveau: "info", valeur: 1, plafond: 0 },
    ]);
  });

  it("compte compression, Vary et Content-Type fautifs", async () => {
    const { poids } = await relever({
      "/fr/audit": () => page(100, 200, { "content-type": "text/html" }),
    });
    expect(evaluerPoids(poids).map((c) => [c.mesure, c.niveau])).toEqual([
      ["compression", "alerte"],
      ["vary", "alerte"],
      ["content-type", "alerte"],
    ]);
  });
});

describe("seuils", () => {
  const p = (htmlMax: number, teteMax: number) => ({
    g: {
      mesurees: 1,
      nonMesurees: 0,
      htmlMax,
      teteMax,
      sansCompression: 0,
      sansVary: 0,
      mauvaisType: 0,
    },
  });
  const niveaux = (h: number, t: number) => evaluerPoids(p(h, t)).map((c) => c.niveau);

  it("info à 60 %, alerte à 80 %, dépassé au-delà du plafond", () => {
    expect(niveaux(1_199_999, 179_999)).toEqual([]);
    expect(niveaux(1_200_000, 180_000)).toEqual(["info", "info"]);
    expect(niveaux(1_600_000, 240_000)).toEqual(["alerte", "alerte"]);
    expect(niveaux(2_000_001, 300_001)).toEqual(["depasse", "depasse"]);
  });
});

describe("de bout en bout", () => {
  const jouer = async (
    dir: string,
    precedent: string,
    sortie: string,
    { audit = 200, accueil = 404 } = {},
  ) => {
    const urls = path.join(dir, "pages.txt");
    writeFileSync(urls, `${S}/fr/audit\n`);
    const f = vi.fn<typeof fetch>(async (u, init) => {
      if (init?.method === "POST") return new Response("{}");
      const chemin = new URL(String(u)).pathname;
      if (chemin === "/fr") return new Response("", { status: accueil });
      if (chemin !== "/fr/audit") return new Response("", { status: 404 });
      return audit === 200 ? page(250_000, 260_000) : new Response("x", { status: audit });
    });
    const journal: string[] = [];
    await executer({
      urls,
      sortie: path.join(dir, sortie),
      precedent: path.join(dir, precedent),
      env: {
        NODE_ENV: "test",
        SITE: S,
        REVALIDATE_SECRET: "s",
        CONTROLE_MISE_EN_LIGNE_ENABLED: "true",
      },
      fetchImpl: f,
      pauseMs: 0,
      log: (l: string) => journal.push(l),
    });
    const posts = f.mock.calls
      .filter((c) => c[1]?.method === "POST")
      .map((c) => ({ url: String(c[0]), corps: JSON.parse(String(c[1]!.body)) }));
    return { posts, journal: journal.join("\n") };
  };
  const alertePoids = (posts: { url: string; corps: { subject?: string } }[]) =>
    posts.some((p) => p.url.endsWith("deploy-notify") && p.corps.subject!.includes("audit head"));

  it("alerte par gabarit à l'entrée du seuil, pas à chaque mise en ligne ; journal complet", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "poids-"));
    const un = await jouer(dir, "absent.json", "un.json");
    expect(alertePoids(un.posts)).toBe(true);
    const journalise = un.posts.find((p) => p.url.endsWith("controle-mise-en-ligne"))!.corps;
    expect(journalise.poids.audit.teteMax).toBe(250_000);
    expect(journalise.constats).toContainEqual({
      gabarit: "audit",
      mesure: "head",
      niveau: "alerte",
      valeur: 250_000,
      plafond: 300_000,
    });
    expect(JSON.parse(readFileSync(path.join(dir, "un.json"), "utf8")).constats).toHaveLength(1);
    expect(alertePoids((await jouer(dir, "un.json", "deux.json")).posts)).toBe(false);
  });

  it("une page devenue illisible puis relue n'alerte pas une seconde fois", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "poids-"));
    await jouer(dir, "absent.json", "un.json");
    await jouer(dir, "un.json", "deux.json", { audit: 500 });
    expect(alertePoids((await jouer(dir, "deux.json", "trois.json")).posts)).toBe(false);
  });

  it("un accueil illisible une fois ne fait pas réalerter les défauts de favicon connus", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "poids-"));
    const lisible = { accueil: 200 };
    await jouer(dir, "absent.json", "un.json", lisible);
    await jouer(dir, "un.json", "deux.json", { accueil: 500 });
    const { posts } = await jouer(dir, "deux.json", "trois.json", lisible);
    expect(posts.some((p) => p.url.endsWith("deploy-notify"))).toBe(false);
  });
});
