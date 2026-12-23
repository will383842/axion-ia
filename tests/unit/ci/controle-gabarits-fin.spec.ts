/**
 * P-obs-2, fin : favicon, gabarit nouveau en erreur, `max-image-preview:none`, journal en base.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  comparer,
  controlerFavicon,
  executer,
  porteNoindex,
} from "../../../scripts/deploy/controle-gabarits.mjs";

const S = "https://axion-ia.com";
const g = (total: number, non200 = 0, noindex = 0) => ({ total, non200, noindex });

describe("noindex", () => {
  it("max-image-preview:none n'est pas un noindex", () => {
    expect(porteNoindex("", "max-image-preview:none, max-video-preview: none")).toBe(false);
    expect(porteNoindex('<meta name="robots" content="index, max-image-preview:none">', null)).toBe(
      false,
    );
    expect(porteNoindex("", "googlebot: none")).toBe(true);
    expect(porteNoindex("", "max-image-preview:none, noindex")).toBe(true);
  });
});

describe("gabarit nouveau", () => {
  it("alerte s'il est en erreur, se tait s'il est sain", () => {
    expect(comparer({ v: g(10), n: g(10, 10) }, { v: g(10) })).toEqual([
      { gabarit: "n", mesure: "non200", avant: 0, apres: 100, total: 10, nouveau: true },
    ]);
    expect(comparer({ v: g(10), n: g(10) }, { v: g(10) })).toEqual([]);
  });
  it("un gabarit passé de moins de 5 pages à 5 et plus n'est pas « nouveau »", () => {
    expect(comparer({ n: g(5, 1) }, { n: g(4, 1) })).toEqual([]);
  });
});

function png(l: number, h = l): Buffer {
  const b = Buffer.alloc(24);
  b.writeUInt32BE(0x89504e47, 0);
  b.writeUInt32BE(0x0d0a1a0a, 4);
  b.writeUInt32BE(l, 16);
  b.writeUInt32BE(h, 20);
  return b;
}
function ico(...tailles: number[]): Buffer {
  const b = Buffer.alloc(6 + 16 * tailles.length);
  b.writeUInt16LE(1, 2);
  b.writeUInt16LE(tailles.length, 4);
  tailles.forEach((t, i) => b.fill(t % 256, 6 + 16 * i, 8 + 16 * i));
  return b;
}

const ACCUEIL =
  '<link rel="icon" href="/favicon.ico" sizes="48x48"/><link rel="icon" href="/icon.png?a1" type="image/png"/>';

function site(remplace: Record<string, () => Response> = {}) {
  const image = (corps: Buffer, type = "image/png") =>
    new Response(new Uint8Array(corps), { headers: { "content-type": type } });
  const base: Record<string, () => Response> = {
    "/fr": () =>
      new Response(ACCUEIL, {
        headers: {
          "content-type": "text/html; charset=utf-8",
          "content-encoding": "br",
          vary: "Accept-Encoding",
        },
      }),
    "/robots.txt": () => new Response("User-agent: *\nDisallow: /api/\n"),
    "/favicon.ico": () => image(ico(16, 32, 48), "image/x-icon"),
    "/icon.png?a1": () => image(png(192)),
    ...remplace,
  };
  return vi.fn<typeof fetch>(async (input, init) => {
    if (init?.method === "POST") return new Response("{}");
    const u = new URL(String(input));
    return base[u.pathname + u.search]?.() ?? new Response("", { status: 404 });
  });
}

describe("favicon", () => {
  const jouer = (f: ReturnType<typeof site>, precedent?: { urls: string[] }) =>
    controlerFavicon({ site: S, fetchImpl: f, precedent });

  it("conforme : aucun écart, adresses relevées sans domaine", async () => {
    expect(await jouer(site())).toEqual({
      urls: ["/favicon.ico", "/icon.png?a1"],
      ecarts: [],
      changee: false,
    });
  });

  it("signale 404, type non image et image non carrée", async () => {
    const r = await jouer(
      site({
        "/favicon.ico": () => new Response("", { status: 404 }),
        "/icon.png?a1": () =>
          new Response(new Uint8Array(png(192, 100)), {
            headers: { "content-type": "image/png" },
          }),
      }),
    );
    expect(r.ecarts).toEqual([
      "/favicon.ico : code 404",
      "/icon.png?a1 : pas carrée",
      "aucune icône carrée de 48 px ou plus",
    ]);
    const t = await jouer(site({ "/favicon.ico": () => new Response("<html>") }));
    expect(t.ecarts).toEqual(["/favicon.ico : pas une image"]);
  });

  it("signale une icône bloquée pour Googlebot-Image par robots.txt", async () => {
    const r = await jouer(
      site({
        "/robots.txt": () =>
          new Response(
            "User-agent: *\nAllow: /\n\nUser-agent: Googlebot-Image\nDisallow: /icon\nAllow: /icon.png$\n",
          ),
      }),
    );
    expect(r.ecarts).toEqual(["/icon.png?a1 : bloquée pour Googlebot-Image"]);
  });

  it("une adresse qui change est une information, pas un écart", async () => {
    const r = await jouer(site(), { urls: ["/favicon.ico", "/icon.png?a0"] });
    expect(r).toMatchObject({ ecarts: [], changee: true });
  });
});

describe("journal en base", () => {
  const preparer = () => {
    const dir = mkdtempSync(path.join(tmpdir(), "gab-"));
    const urls = path.join(dir, "pages.txt");
    const sortie = path.join(dir, "apres.json");
    writeFileSync(urls, `${S}/fr\n`);
    return { urls, sortie, precedent: path.join(dir, "absent.json") };
  };
  const env = {
    NODE_ENV: "test" as const,
    GITHUB_SHA: "bbbbbbbbbbbb",
    REVALIDATE_SECRET: "s",
    SITE: S,
  };
  const posts = (f: ReturnType<typeof site>) =>
    f.mock.calls.filter((c) => c[1]?.method === "POST").map((c) => String(c[0]));

  it("allumé : le relevé part au journal même sans écart ; éteint : rien ne part", async () => {
    const eteint = site();
    await executer({ ...preparer(), env, fetchImpl: eteint, pauseMs: 0, log: () => {} });
    expect(posts(eteint)).toEqual([]);
    const allume = site();
    const p = preparer();
    await executer({
      ...p,
      env: { ...env, CONTROLE_MISE_EN_LIGNE_ENABLED: "true" },
      fetchImpl: allume,
      pauseMs: 0,
      log: () => {},
    });
    expect(posts(allume)).toEqual([`${S}/api/internal/controle-mise-en-ligne`]);
    const corps = JSON.parse(
      String(allume.mock.calls.find((c) => c[1]?.method === "POST")![1]!.body),
    );
    expect(corps).toMatchObject({ sha: "bbbbbbbb", ecarts: [], favicon: { ecarts: [] } });
    expect(JSON.parse(readFileSync(p.sortie, "utf8")).favicon.urls).toHaveLength(2);
  });

  it("un favicon en défaut alerte, même au premier passage", async () => {
    const f = site({ "/favicon.ico": () => new Response("", { status: 404 }) });
    await executer({
      ...preparer(),
      env: { ...env, CONTROLE_MISE_EN_LIGNE_ENABLED: "true" },
      fetchImpl: f,
      pauseMs: 0,
      log: () => {},
    });
    expect(posts(f)[0]).toBe(`${S}/api/internal/deploy-notify`);
  });

  it("le même défaut de favicon n'alerte pas à chaque mise en ligne ; un nouveau défaut alerte", async () => {
    const jouerAvec = async (ecarts: string[]) => {
      const f = site({ "/favicon.ico": () => new Response("", { status: 404 }) });
      const p = preparer();
      writeFileSync(
        p.precedent,
        JSON.stringify({ sha: "aaaaaaaa", gabarits: {}, favicon: { urls: [], ecarts } }),
      );
      await executer({
        ...p,
        env: { ...env, CONTROLE_MISE_EN_LIGNE_ENABLED: "true" },
        fetchImpl: f,
        pauseMs: 0,
        log: () => {},
      });
      return posts(f);
    };
    expect(await jouerAvec(["/favicon.ico : code 404"])).toEqual([
      `${S}/api/internal/controle-mise-en-ligne`,
    ]);
    expect((await jouerAvec(["/icon.png?a1 : pas carrée"]))[0]).toBe(
      `${S}/api/internal/deploy-notify`,
    );
  });
});
