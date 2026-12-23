import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  comparer,
  controler,
  executer,
  gabarit,
  porteNoindex,
} from "../../../scripts/deploy/controle-gabarits.mjs";

const S = "https://axion-ia.com";
const page = (corps = "", init: ResponseInit = {}) =>
  new Response(corps, {
    ...init,
    headers: { "cf-cache-status": "HIT", ...(init.headers as Record<string, string>) },
  });

describe("gabarit", () => {
  it.each([
    ["/fr", "accueil"],
    ["/fr/audit", "audit"],
    ["/fr/blog/un-article", "blog/*"],
    ["/fr/blog/page/2", "blog/page"],
    ["/fr/audit/par-ville/grenoble", "audit/par-ville"],
    ["/fr/implantations", "implantations"],
    ["/fr/implantations/bretagne", "implantations/region"],
    ["/fr/implantations/bretagne/rennes", "implantations/ville"],
    ["/fr/implantations/bretagne/departement/35", "implantations/departement"],
  ])("%s → %s", (chemin, attendu) => {
    expect(gabarit(`${S}${chemin}`)).toBe(attendu);
  });
});

describe("porteNoindex", () => {
  it("lit l'en-tête, la balise robots et la balise googlebot", () => {
    expect(porteNoindex("", "noindex, follow")).toBe(true);
    expect(porteNoindex('<meta name="robots" content="noindex">', null)).toBe(true);
    expect(porteNoindex('<meta content="none" name="googlebot">', null)).toBe(true);
    expect(porteNoindex('<meta name="robots" content="index, follow">', null)).toBe(false);
    expect(porteNoindex("<p>noindex</p>", null)).toBe(false);
  });
});

describe("controler", () => {
  it("compte code, noindex et cf-cache-status par gabarit, sans adresse ni corps", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async (input) => {
      const url = String(input);
      if (url.endsWith("/a")) return page("", { status: 500 });
      if (url.endsWith("/b")) return page('<meta name="robots" content="noindex">');
      if (url.endsWith("/panne")) throw new Error("réseau");
      return page("ok");
    });
    const r = await controler(
      ["a", "b", "c", "panne"].map((s) => `${S}/fr/blog/${s}`),
      { fetchImpl, pauseMs: 0 },
    );
    expect(r["blog/*"]).toEqual({
      total: 4,
      non200: 2,
      noindex: 1,
      codes: { "0": 1, "200": 2, "500": 1 },
      cache: { HIT: 3, absent: 1 },
    });
    expect(JSON.stringify(r)).not.toContain("axion-ia.com");
  });
});

const g = (total: number, non200 = 0, noindex = 0) => ({ total, non200, noindex });

describe("comparer", () => {
  it("signale une part qui monte de plus de 2 points sur un gabarit d'au moins 5 URL", () => {
    expect(comparer({ v: g(100, 3) }, { v: g(100) })).toEqual([
      { gabarit: "v", mesure: "non200", avant: 0, apres: 3, total: 100 },
    ]);
    expect(comparer({ v: g(100, 0, 100) }, { v: g(100) })).toHaveLength(1);
  });
  it("se tait à 2 points ou moins, ou sans précédent", () => {
    expect(comparer({ v: g(100, 2) }, { v: g(100) })).toEqual([]);
    expect(comparer({ v: g(100, 50) }, null)).toEqual([]);
  });
  it("regroupe les gabarits de moins de 5 URL (pages uniques)", () => {
    const avant = Object.fromEntries(["a", "b", "c", "d", "e"].map((k) => [k, g(1)]));
    const apres = { ...avant, a: g(1, 0, 1) };
    expect(comparer(apres, avant)).toEqual([
      { gabarit: "petits-gabarits", mesure: "noindex", avant: 0, apres: 20, total: 5 },
    ]);
  });
});

describe("executer", () => {
  const preparer = () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gab-"));
    const urls = path.join(dir, "pages.txt");
    const precedent = path.join(dir, "avant.json");
    const sortie = path.join(dir, "apres.json");
    writeFileSync(urls, [1, 2, 3, 4, 5].map((n) => `${S}/fr/blog/${n}`).join("\n"));
    writeFileSync(precedent, JSON.stringify({ sha: "aaaaaaaa", gabarits: { "blog/*": g(5) } }));
    return { urls, precedent, sortie };
  };
  const faux = () =>
    vi.fn<typeof fetch>(async (_url, init) =>
      init?.method === "POST" ? new Response("{}") : page("", { status: 404 }),
    );
  const posts = (f: ReturnType<typeof faux>) => f.mock.calls.filter((c) => c[1]?.method === "POST");
  const env = {
    NODE_ENV: "test" as const,
    GITHUB_SHA: "bbbbbbbbbbbb",
    REVALIDATE_SECRET: "s",
    SITE: S,
  };

  it("écrit le JSON et n'envoie rien tant que l'interrupteur est éteint", async () => {
    const f = faux();
    const p = preparer();
    const r = await executer({ ...p, env, fetchImpl: f, pauseMs: 0, log: () => {} });
    expect(r.ecarts).toHaveLength(1);
    expect(JSON.parse(readFileSync(p.sortie, "utf8"))).toMatchObject({
      sha: "bbbbbbbb",
      shaPrecedent: "aaaaaaaa",
      gabarits: { "blog/*": { total: 5, non200: 5 } },
    });
    expect(posts(f)).toHaveLength(0);
  });

  it("allumé, alerte la console avec un sha « -warm » (hors journal des déploiements)", async () => {
    const f = faux();
    await executer({
      ...preparer(),
      env: { ...env, CONTROLE_MISE_EN_LIGNE_ENABLED: "true" },
      fetchImpl: f,
      pauseMs: 0,
      log: () => {},
    });
    const [url, init] = posts(f)[0]!;
    expect(url).toBe(`${S}/api/internal/deploy-notify`);
    const corps = JSON.parse(String(init!.body));
    expect(corps).toMatchObject({ success: false, sha: "bbbbbbbb-gab-warm" });
    expect(corps.subject.length).toBeLessThanOrEqual(300);
    expect(corps.deployResult.length).toBeLessThanOrEqual(40);
  });
});

describe("panne générale", () => {
  const urls = Array.from({ length: 30 }, (_, n) => `${S}/fr/blog/${n}`);

  it("borne les seconds essais, pour que le relevé sorte avant la fin du job", async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => page("", { status: 500 }));
    const r = await controler(urls, { fetchImpl, pauseMs: 0, secondsEssaisMax: 4 });
    expect(fetchImpl).toHaveBeenCalledTimes(34);
    expect(r["blog/*"]).toMatchObject({ total: 30, non200: 30 });
  });

  it("s'arrête à l'échéance et rend un relevé partiel", async () => {
    let t = 0;
    const fetchImpl = vi.fn<typeof fetch>(async () => {
      t += 1000;
      return page("ok");
    });
    const r = await controler(urls, {
      fetchImpl,
      concurrence: 1,
      dureeMaxMs: 5000,
      horloge: () => t,
    });
    expect(r["blog/*"]!.total).toBe(5);
  });
});
