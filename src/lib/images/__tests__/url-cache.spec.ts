// @vitest-environment node
import { afterEach, describe, expect, it } from "vitest";

import {
  CACHE_NON_VERSIONNE,
  CACHE_VERSIONNE,
  IMAGES_VERSION,
  enTetesCache,
  estVersionnee,
} from "../cache";
import { altImage, urlImage } from "..";
import { lireUrlImage } from "../url";

const CLE = "cle-de-test-0123456789abcdef";
const ancienne = process.env["IMAGES_SIGNATURE_CLE"];
afterEach(() => {
  if (ancienne === undefined) delete process.env["IMAGES_SIGNATURE_CLE"];
  else process.env["IMAGES_SIGNATURE_CLE"] = ancienne;
});

const parametres = (url: string) => new URL(url, "https://exemple.test").searchParams;

describe("url signée", () => {
  it("avec clé : v et s présents, relecture fidèle", () => {
    process.env["IMAGES_SIGNATURE_CLE"] = CLE;
    const url = urlImage("service", { titre: "Audit sans jargon" });
    const p = parametres(url);
    expect(url.startsWith("/api/og/carte/service?")).toBe(true);
    expect(p.get("v")).toBe(IMAGES_VERSION);
    expect(p.get("s")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const lu = lireUrlImage("service", p);
    expect(lu).toMatchObject({
      role: "service",
      repli: false,
      versionnee: true,
      donnees: { titre: "Audit sans jargon" },
    });
  });

  it("signature invalide, données altérées, rôle changé ou version changée : carte « marque » neutre", () => {
    process.env["IMAGES_SIGNATURE_CLE"] = CLE;
    const p = parametres(urlImage("service", { titre: "Audit sans jargon" }));
    const altere = new URLSearchParams(p);
    altere.set("d", Buffer.from(JSON.stringify({ titre: "Autre chose" })).toString("base64url"));
    expect(lireUrlImage("service", altere)).toMatchObject({ role: "marque", repli: true });
    expect(lireUrlImage("article", p)).toMatchObject({ role: "marque", repli: true });
    const vieux = new URLSearchParams(p);
    vieux.set("v", "0");
    expect(lireUrlImage("service", vieux)).toMatchObject({
      role: "marque",
      repli: true,
      versionnee: false,
    });
    const faux = new URLSearchParams(p);
    faux.set("s", "x".repeat(43));
    expect(lireUrlImage("service", faux)).toMatchObject({ role: "marque", repli: true });
    expect(lireUrlImage("inconnu", p)).toMatchObject({ role: "marque", repli: true });
  });

  it("sans clé : carte « marque » neutre, sans donnée dans l'URL", () => {
    delete process.env["IMAGES_SIGNATURE_CLE"];
    const url = urlImage("service", { titre: "Audit sans jargon" });
    expect(url).toBe(`/api/og/carte/marque?v=${IMAGES_VERSION}`);
    const p = parametres(urlImage("service", { titre: "x" }));
    expect(lireUrlImage("service", p)).toMatchObject({ role: "marque", repli: true });
  });

  it("une clé trop courte vaut une absence de clé", () => {
    process.env["IMAGES_SIGNATURE_CLE"] = "court";
    expect(urlImage("service", { titre: "Audit sans jargon" })).toBe(
      `/api/og/carte/marque?v=${IMAGES_VERSION}`,
    );
  });
});

describe("cache", () => {
  it("URL versionnée : un an, immuable ; sinon un jour, une semaine en CDN, revalidation", () => {
    expect(enTetesCache(true)["Cache-Control"]).toBe("public, max-age=31536000, immutable");
    expect(enTetesCache(false)["Cache-Control"]).toBe(
      "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400",
    );
    expect(CACHE_VERSIONNE).not.toBe(CACHE_NON_VERSIONNE);
    expect(estVersionnee(IMAGES_VERSION)).toBe(true);
    expect(estVersionnee("0")).toBe(false);
    expect(estVersionnee(null)).toBe(false);
  });

  it("altImage reste utilisable sans clé", () => {
    expect(altImage("service", { titre: "Audit sans jargon" })).toMatch(/Axion-IA\.com/);
  });
});
