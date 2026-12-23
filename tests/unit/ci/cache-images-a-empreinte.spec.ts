/**
 * Cache des fichiers de `public/images` (décision D3) : un an seulement quand l'adresse porte
 * l'empreinte du contenu (`?v=<12 signes du SHA-256>`). Une adresse nue, ou versionnée par une
 * date, peut servir un fichier remplacé sous le même nom : elle ne doit jamais être figée.
 */
import type { IncomingMessage } from "node:http";

import { modifyRouteRegex } from "next/dist/lib/redirect-status";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { matchHas } from "next/dist/shared/lib/router/utils/prepare-destination";
import { describe, expect, it } from "vitest";

import { imageVersionFor, withImageVersion } from "@/server/image-bank/utils/paths";

import config from "../../../next.config";

type Regle = {
  source: string;
  has?: Parameters<typeof matchHas>[2];
  headers: Array<{ key: string; value: string }>;
};

/** Comme Next : chemin ET condition `has`, la dernière règle qui pose la clé l'emporte. */
async function cache(adresse: string): Promise<string | undefined> {
  const url = new URL(adresse, "http://localhost");
  let v: string | undefined;
  for (const r of (await config.headers?.()) as Regle[]) {
    const chemin = getPathMatch(r.source, {
      removeUnnamedParams: true,
      strict: true,
      regexModifier: (regex: string) => modifyRouteRegex(regex),
    })(url.pathname);
    if (!chemin) continue;
    const requete = { headers: {} } as IncomingMessage;
    if (r.has && !matchHas(requete, Object.fromEntries(url.searchParams), r.has)) continue;
    for (const h of r.headers) if (h.key.toLowerCase() === "cache-control") v = h.value;
  }
  return v;
}

const UN_AN = "public, max-age=31536000, immutable";
const EMPREINTE = { fileHash: "0123456789ab".padEnd(64, "c"), updatedAt: "2026-12-22T00:00:00Z" };

describe("cache des images de public/images", () => {
  it("un an quand l'adresse porte l'empreinte du contenu", async () => {
    for (const f of ["/images/a.webp", "/images/a-thumb-b.webp"]) {
      expect(await cache(withImageVersion(f, imageVersionFor(EMPREINTE))), f).toBe(UN_AN);
    }
  });

  it("jamais figée : adresse nue, version tirée d'une date, version inventée", async () => {
    const date = imageVersionFor({ updatedAt: EMPREINTE.updatedAt });
    for (const f of [
      "/images/a.webp",
      withImageVersion("/images/a.webp", date),
      "/images/a.webp?v=",
      "/images/a.webp?v=1",
      "/images/a.webp?v=0123456789abc",
      "/images/a.webp?w=0123456789ab",
    ]) {
      expect(await cache(f), f).toBeUndefined();
    }
  });

  // Leur `?v=` est l'empreinte du WebP principal : remplacés seuls, ils garderaient leur adresse.
  it("jamais figés : l'AVIF et la vignette, qui portent l'empreinte d'un autre fichier", async () => {
    for (const f of ["/images/a.avif", "/images/a-thumb.webp"]) {
      expect(await cache(withImageVersion(f, imageVersionFor(EMPREINTE))), f).toBeUndefined();
    }
  });

  it("rien d'autre que les fichiers d'image directement sous /images/", async () => {
    for (const f of ["/images/x/a.webp", "/images/a", "/images/a.csv", "/fr/galerie", "/a.webp"]) {
      expect(await cache(`${f}?v=0123456789ab`), f).toBeUndefined();
    }
  });
});
