// @vitest-environment node
// Envoi IndexNow des pages d'image : éteint par défaut, et jamais une page en défaut.

import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

import { beforeEach, describe, expect, it, vi } from "vitest";

import { etatVide } from "@/lib/seo/indexnow-delta";

import {
  lireArguments,
  preparerEnvoi,
  type Options,
} from "../../../../scripts/image-bank/indexnow-images";

const BASE = "https://axion-ia.com";
const MAINTENANT = new Date("2026-12-22T12:00:00Z");
const HUB = `${BASE}/fr/galerie`;
const VUE = `${HUB}?module=audits`;
const VIEILLE = `${HUB}?module=ville`;
const CASSEE = `${HUB}/fiche-cassee`;

const page = (url: string) =>
  `<html><head><link rel="canonical" href="${url}"/><script type="application/ld+json">{"@type":"WebPage"}</script></head><body><h1>Galerie</h1></body></html>`;
const entree = (url: string, date: string) =>
  `<url><loc>${url}</loc><lastmod>${date}</lastmod></url>`;

const REPONSES: Record<string, string> = {
  [`${BASE}/robots.txt`]: "User-agent: *\nAllow: /",
  [`${BASE}/sitemap-index.xml`]: `<sitemapindex><sitemap><loc>${BASE}/images.xml</loc></sitemap></sitemapindex>`,
  [`${BASE}/images.xml`]: `<urlset>${entree(HUB, "2026-12-22T10:00:00Z")}${entree(VUE, "2026-12-22T09:00:00Z")}${entree(VIEILLE, "2026-10-01T00:00:00Z")}${entree(CASSEE, "2026-12-22T09:00:00Z")}${entree(`${BASE}/fr/audit`, "2026-12-22T09:00:00Z")}</urlset>`,
  [HUB]: page(HUB),
  [VUE]: page(VUE),
};

const fetch = vi.fn(async (url: string | URL | Request, _init?: RequestInit) => {
  const corps = REPONSES[String(url)];
  return new Response(corps ?? "", { status: corps === undefined ? 404 : 200 });
});
const soumettre = vi.fn<NonNullable<Options["soumettre"]>>(async () => ({
  accepted: "https://www.bing.com/indexnow",
  attempts: [],
}));

let fichierEtat = "";
const lancer = (env: Record<string, string>, envoyer = false, base = BASE) =>
  preparerEnvoi({
    base,
    delaiMs: 0,
    envoyer,
    env,
    maintenant: MAINTENANT,
    fetch: fetch as unknown as typeof globalThis.fetch,
    soumettre,
    journal: () => {},
  });
const permis = () => ({
  INDEXNOW_IMAGES_ENABLED: "true",
  INDEXNOW_KEY: "cle-de-test",
  INDEXNOW_ETAT_FICHIER: fichierEtat,
});

beforeEach(() => {
  fetch.mockClear();
  soumettre.mockClear();
  fichierEtat = path.join(mkdtempSync(path.join(tmpdir(), "indexnow-")), "etat.json");
  writeFileSync(fichierEtat, JSON.stringify(etatVide()));
});

describe("essai à blanc", () => {
  it("liste les pages modifiées et saines, sans rien envoyer, même tout allumé", async () => {
    const bilan = await lancer(permis());
    expect(bilan).toEqual({ code: 1, aSignaler: [HUB, VUE], envoye: false });
    expect(soumettre).not.toHaveBeenCalled();
    for (const [, init] of fetch.mock.calls) expect(init?.method).toBe("GET");
    expect(readFileSync(fichierEtat, "utf8")).toBe(JSON.stringify(etatVide()));
  });

  it("marche sans clé ni état", async () => {
    expect((await lancer({})).aSignaler).toEqual([HUB, VUE]);
  });

  it("est le mode par défaut de la ligne de commande", () => {
    expect(lireArguments([])).toEqual({});
    expect(lireArguments(["--envoyer"])).toEqual({ envoyer: true });
    expect(() => lireArguments(["--force"])).toThrow("argument inconnu");
  });
});

describe("envoi réel", () => {
  it.each(["INDEXNOW_IMAGES_ENABLED", "INDEXNOW_KEY", "INDEXNOW_ETAT_FICHIER"])(
    "est refusé sans %s, avant toute lecture",
    async (manque) => {
      const env: Record<string, string> = permis();
      delete env[manque];
      expect(await lancer(env, true)).toEqual({ code: 2, aSignaler: [], envoye: false });
      expect(fetch).not.toHaveBeenCalled();
      expect(soumettre).not.toHaveBeenCalled();
    },
  );

  it("est refusé vers une autre adresse que le site", async () => {
    expect((await lancer(permis(), true, "http://localhost:3000")).code).toBe(2);
    expect(soumettre).not.toHaveBeenCalled();
  });

  it("n'envoie que les pages saines, puis plus rien au second passage", async () => {
    expect((await lancer(permis(), true)).envoye).toBe(true);
    expect(soumettre.mock.calls).toEqual([["axion-ia.com", "cle-de-test", [HUB, VUE]]]);
    const etat = JSON.parse(readFileSync(fichierEtat, "utf8"));
    expect(Object.keys(etat.empreintes)).toEqual([HUB, VUE]);
    expect(etat.quota).toEqual({ "2026-12-22": 2 });

    expect((await lancer(permis(), true)).envoye).toBe(false);
    expect(soumettre).toHaveBeenCalledTimes(1);
  });

  it("ne marque rien comme signalé si tous les moteurs refusent", async () => {
    soumettre.mockResolvedValueOnce({ accepted: null, attempts: [] });
    expect(await lancer(permis(), true)).toMatchObject({ code: 1, envoye: false });
    expect(readFileSync(fichierEtat, "utf8")).toBe(JSON.stringify(etatVide()));
  });
});
