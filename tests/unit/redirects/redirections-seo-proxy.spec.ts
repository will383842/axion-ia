// K10 : redirections 301 validées à l'écran, lues par le proxy. Éteint = aucun appel, aucun effet.
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next-auth", () => ({
  default: () => ({ auth: (f: (r: unknown) => unknown) => (r: unknown) => f(r) }),
}));
vi.mock("next-intl/middleware", () => ({
  default: () => () => new Response("page", { status: 200 }),
}));

import proxy from "@/proxy";
import {
  AGE_MAX_MS,
  cibleRedirectionSeo,
  reinitialiserRedirectionsSeo,
  TTL_MS,
} from "@/lib/seo/redirections-edge";
import { MAX_REDIRECTIONS } from "@/lib/seo/redirections-regles";

const A = "/fr/blog/ancien";
const B = "/fr/blog/nouveau";
const ALLUME = { SEO_REDIRECTIONS_ENABLED: "true" };
const liste = (corps: string, statut = 200) =>
  vi.fn(async () => new Response(corps, { status: statut }));
const vider = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
  await new Promise((r) => setTimeout(r, 0));
};

beforeEach(() => {
  reinitialiserRedirectionsSeo();
  // Le proxy lit aussi la liste des articles retirés : jamais d'appel réseau depuis les tests.
  vi.stubGlobal("fetch", liste(""));
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

/** Première demande (déclenche la lecture), puis la réponse une fois la liste en mémoire. */
async function lire(chemin: string, f: ReturnType<typeof liste>, t = 1_000) {
  const deps = { fetchImpl: f, origine: "https://axion-ia.com", maintenant: () => t, env: ALLUME };
  cibleRedirectionSeo(chemin, "GET", true, deps);
  await vider();
  return cibleRedirectionSeo(chemin, "GET", true, deps);
}

describe("liste en mémoire", () => {
  it("éteint : aucune lecture, aucune redirection", async () => {
    const f = liste(`${A}\t${B}\n`);
    for (const v of [undefined, "false", "TRUE", "1"])
      expect(
        cibleRedirectionSeo(A, "GET", true, { fetchImpl: f, env: { SEO_REDIRECTIONS_ENABLED: v } }),
      ).toBeNull();
    await vider();
    expect(f).not.toHaveBeenCalled();
  });

  it("allumé : redirige après lecture ; la première visite n'attend jamais", async () => {
    const f = liste(`${A}\t${B}\n`);
    const deps = { fetchImpl: f, maintenant: () => 1, env: ALLUME };
    expect(cibleRedirectionSeo(A, "GET", true, deps)).toBeNull();
    await vider();
    expect(cibleRedirectionSeo(A, "GET", true, deps)).toBe(B);
    expect(cibleRedirectionSeo(A, "HEAD", true, deps)).toBe(B);
    expect(cibleRedirectionSeo(A, "POST", true, deps)).toBeNull();
    expect(cibleRedirectionSeo("/fr/blog/autre", "GET", true, deps)).toBeNull();
  });

  it("jamais une requête par visite : 200 demandes, un seul appel par période", async () => {
    const f = liste(`${A}\t${B}\n`);
    let t = 1_000;
    const deps = { fetchImpl: f, maintenant: () => t, env: ALLUME };
    for (let i = 0; i < 200; i += 1) cibleRedirectionSeo(A, "GET", true, deps);
    await vider();
    for (let i = 0; i < 200; i += 1) cibleRedirectionSeo(A, "GET", true, deps);
    expect(f).toHaveBeenCalledTimes(1);
    t += TTL_MS + 1;
    cibleRedirectionSeo(A, "GET", true, deps);
    await vider();
    expect(f).toHaveBeenCalledTimes(2);
  });

  it.each([
    ["erreur 503", () => liste("panne", 503)],
    [
      "réseau coupé",
      () =>
        vi.fn(async () => {
          throw new Error("réseau");
        }),
    ],
    ["page d'erreur en 200", () => liste("<!doctype html>\n<p>Maintenance</p>\n")],
  ])("panne après un succès (%s) : l'ancienne liste sert encore, bornée", async (_n, panne) => {
    const t = 1_000;
    const f = panne() as never;
    expect(await lire(A, liste(`${A}\t${B}\n`), t)).toBe(B);
    expect(await lire(A, f, t + TTL_MS + 1)).toBe(B);
    // La panne dure : au-delà de l'âge maximal, plus rien n'est redirigé.
    expect(await lire(A, f, t + AGE_MAX_MS)).toBe(B);
    expect(await lire(A, f, t + AGE_MAX_MS + 1)).toBeNull();
  });

  it("liste vide valide (tout annulé) : appliquée tout de suite", async () => {
    expect(await lire(A, liste(`${A}\t${B}\n`))).toBe(B);
    expect(await lire(A, liste(""), 1_001 + TTL_MS)).toBeNull();
  });

  it("une liste trop vieille n'est plus appliquée", async () => {
    expect(await lire(A, liste(`${A}\t${B}\n`))).toBe(B);
    const jamais = vi.fn(() => new Promise<Response>(() => {}));
    const deps = { fetchImpl: jamais, maintenant: () => 1_001 + AGE_MAX_MS, env: ALLUME };
    expect(cibleRedirectionSeo(A, "GET", true, deps)).toBeNull();
  });

  it("boucle, chaîne, cible externe, admin, API : lignes ignorées", async () => {
    const f = liste(
      [
        "/fr/blog/a\t/fr/blog/b",
        "/fr/blog/b\t/fr/blog/a",
        "/fr/blog/c\t/fr/blog/c",
        "/fr/blog/d\t/fr/blog/a",
        "/fr/blog/e\thttps://ailleurs.example/x",
        "/fr/blog/f\t//ailleurs.example",
        "/fr/admin-x/y\t/fr/blog/z",
        "/api/x\t/fr/blog/z",
        "/fr\t/fr/blog/z",
        "/fr/blog/g\t/fr/blog/h",
      ].join("\n"),
    );
    for (const s of ["a", "b", "c", "d", "e", "f"])
      expect(await lire(`/fr/blog/${s}`, f), s).toBeNull();
    for (const s of ["/fr/admin-x/y", "/api/x", "/fr"]) expect(await lire(s, f), s).toBeNull();
    expect(await lire("/fr/blog/g", f)).toBe("/fr/blog/h");
  });

  it("mémoire bornée", async () => {
    const n = MAX_REDIRECTIONS + 5;
    const f = liste(
      Array.from({ length: n }, (_, i) => `/fr/blog/s${i}\t/fr/blog/c${i}`).join("\n"),
    );
    expect(await lire(`/fr/blog/s${MAX_REDIRECTIONS - 1}`, f)).not.toBeNull();
    expect(await lire(`/fr/blog/s${MAX_REDIRECTIONS}`, f)).toBeNull();
  });

  it("un seul saut depuis /blog/x et /en/blog/x (anglais éteint)", async () => {
    const f = liste(`${A}\t${B}\n`);
    expect(await lire("/blog/ancien", f)).toBe(B);
    expect(await lire("/en/blog/ancien", f)).toBe(B);
    const deps = { fetchImpl: f, maintenant: () => 1_000, env: ALLUME };
    expect(cibleRedirectionSeo("/en/blog/ancien", "GET", false, deps)).toBeNull();
  });
});

describe("proxy réel", () => {
  const passer = (chemin: string, init?: { method: string; headers?: Record<string, string> }) =>
    proxy(new NextRequest(`https://axion-ia.com${chemin}`, init), {} as never) as Promise<Response>;
  const empreinte = async (r: Response) => ({
    statut: r.status,
    corps: await r.text(),
    entetes: [...r.headers]
      .map(([k, v]) => [k, v.replace(/nonce-[^']+/g, "nonce")])
      .filter(([k]) => k !== "x-nonce"),
  });

  it("éteint : réponse identique, `fetch` jamais appelé", async () => {
    const f = liste(`${A}\t${B}\n`);
    vi.stubGlobal("fetch", f);
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", undefined);
    const chemins = [A, "/blog/ancien", "/en/blog/ancien", "/fr/a-propos"];
    const eteint = [];
    for (const c of chemins) eteint.push(await empreinte(await passer(c)));
    // Le proxy lit aussi la liste des articles retirés (410) : seule celle des redirections compte ici.
    expect(JSON.stringify(f.mock.calls)).not.toContain("redirections");
    expect(eteint.map((e) => e.statut)).toEqual([200, 301, 301, 200]);
    // Allumé avec une liste vide : mêmes octets.
    vi.stubGlobal("fetch", liste(""));
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    for (const [i, c] of chemins.entries())
      expect(await empreinte(await passer(c))).toEqual(eteint[i]);
  });

  it("allumé : 301 en un saut, paramètres gardés, cache court (annulation rapide)", async () => {
    vi.stubGlobal("fetch", liste(`${A}\t${B}\n`));
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    await passer(A);
    await vider();
    for (const c of [A, "/blog/ancien", "/en/blog/ancien"]) {
      const r = await passer(`${c}?utm_source=x`);
      expect(r.status).toBe(301);
      expect(r.headers.get("location")).toBe(`https://axion-ia.com${B}?utm_source=x`);
      expect(r.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
    }
    expect((await passer(A, { method: "POST" })).status).toBe(200);
    expect((await passer(B)).status).toBe(200);
  });

  it("administrateur connecté : 301 jamais en cache partagé (Auth.js y ajoute son cookie de session)", async () => {
    vi.stubGlobal("fetch", liste(`${A}\t${B}\n`));
    vi.stubEnv("SEO_REDIRECTIONS_ENABLED", "true");
    await passer(A);
    await vider();
    for (const nom of ["__Secure-authjs.session-token", "authjs.session-token.0"]) {
      const r = await passer(A, { method: "GET", headers: { cookie: `${nom}=x` } });
      expect(r.status, nom).toBe(301);
      expect(r.headers.get("cache-control"), nom).toBe("private, no-store");
    }
    const autre = await passer(A, { method: "GET", headers: { cookie: "axion_utm=x" } });
    expect(autre.headers.get("cache-control")).toBe("public, max-age=300, s-maxage=300");
  });
});
