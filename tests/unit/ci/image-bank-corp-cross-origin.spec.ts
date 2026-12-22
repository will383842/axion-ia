/**
 * IMG-03 (refonte 2027, § 10.2) — les images de la banque (`/image-bank/<id>/<fichier>`) se chargent
 * depuis d'autres sites (Google Images, Bing, intégrations CC BY) : la règle globale
 * `Cross-Origin-Resource-Policy: same-origin` les bloque. Une règle dédiée pose `cross-origin`.
 *
 * Le cache long (an, immutable) reste posé par la route elle-même, et UNIQUEMENT sur l'adresse
 * versionnée (`?v=`) : aucune règle de `next.config.ts` ne doit poser de `Cache-Control` ici
 * (il doublerait l'en-tête de la route, cf. `cache-public-fichiers-seulement.spec.ts`).
 */
import { modifyRouteRegex } from "next/dist/lib/redirect-status";
import { getPathMatch } from "next/dist/shared/lib/router/utils/path-match";
import { describe, expect, it } from "vitest";

import config from "../../../next.config";

type Regle = { source: string; headers: Array<{ key: string; value: string }> };

function correspond(source: string, chemin: string): boolean {
  return (
    getPathMatch(source, {
      removeUnnamedParams: true,
      strict: true,
      regexModifier: (regex: string) => modifyRouteRegex(regex),
    })(chemin) !== false
  );
}

/** Comme Next : la dernière règle qui pose une clé l'emporte. */
function valeurFinale(regles: Regle[], chemin: string, cle: string): string | undefined {
  let v: string | undefined;
  for (const r of regles) {
    if (!correspond(r.source, chemin)) continue;
    for (const h of r.headers) if (h.key.toLowerCase() === cle) v = h.value;
  }
  return v;
}

describe("IMG-03 : CORP des images de la banque", () => {
  it("un fichier d'image est servi en cross-origin, le reste du site reste same-origin", async () => {
    const regles = (await config.headers?.()) as Regle[];
    for (const f of ["image-lg.webp", "image-md.avif", "thumb.webp", "og.webp"]) {
      expect(valeurFinale(regles, `/image-bank/0b7e/${f}`, "cross-origin-resource-policy")).toBe(
        "cross-origin",
      );
    }
    expect(valeurFinale(regles, "/fr/a-propos", "cross-origin-resource-policy")).toBe(
      "same-origin",
    );
  });

  it("une photo du fondateur (nom parlant) est servie en cross-origin comme les autres", async () => {
    const regles = (await config.headers?.()) as Regle[];
    for (const f of [
      "williams-jullin-portrait-0b7e1234-lg.webp",
      "axion-ia-williams-jullin-bureau-0b7e1234-og.webp",
    ]) {
      expect(valeurFinale(regles, `/image-bank/0b7e/${f}`, "cross-origin-resource-policy")).toBe(
        "cross-origin",
      );
    }
    expect(
      valeurFinale(
        regles,
        "/image-bank/0b7e/atelier-equipe-0b7e1234-lg.webp",
        "cross-origin-resource-policy",
      ),
    ).toBe("cross-origin");
  });

  it("aucune règle de next.config ne pose de Cache-Control sur /image-bank (la route le fait)", async () => {
    const regles = (await config.headers?.()) as Regle[];
    expect(valeurFinale(regles, "/image-bank/0b7e/image-lg.webp", "cache-control")).toBeUndefined();
  });

  it("une image de /images/ est cross-origin ; pages, API et _next restent inchangés", async () => {
    const regles = (await config.headers?.()) as Regle[];
    const c = "cross-origin-resource-policy";
    for (const f of [
      "/images/photo.webp",
      "/images/presse/portrait-fondateur-axion-ia-bureau.webp",
      "/images/presse/portrait-fondateur-axion-ia-muret-de-pierre-hd.jpg",
      "/images/apporteurs/supports/miniatures/a.png",
      "/images/logo.svg",
      "/images/x.avif",
    ]) {
      expect(valeurFinale(regles, f, c)).toBe("cross-origin");
    }
    for (const f of [
      "/fr/a-propos",
      "/images",
      "/images/page.html",
      "/api/images/x.webp",
      "/_next/static/x.webp",
    ]) {
      expect(valeurFinale(regles, f, c)).toBe("same-origin");
    }
    expect(valeurFinale(regles, "/images/presse/a.webp", "cache-control")).toBeUndefined();
  });
});
