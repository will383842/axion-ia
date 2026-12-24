import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";
import { FICHES_HUB_STATIQUES } from "@/content/equipe/hub";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import {
  WILLIAMS_PHOTO,
  WILLIAMS_PHOTO_URL,
  buildPersonWilliamsJsonLd,
} from "@/lib/seo/williams-person";

/**
 * Le même portrait était servi sous deux adresses. Une image, une adresse : celle de
 * `williams-person.ts`. L'ancien fichier reste dans `public/`, plus rien ne le cite.
 */
const ANCIENNE = "home-founder-william.avif";
const RACINE = process.cwd();
const SRC = join(RACINE, "src");
const EST_TEST = /(^|\/)__tests__\/|\.(spec|test)\.[cm]?[jt]sx?$/;

const fichiersSrc = readdirSync(SRC, { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile() && /\.([cm]?[jt]sx?|json|css|mdx?)$/.test(f.name))
  .map((f) => join(f.parentPath, f.name))
  .filter((f) => !EST_TEST.test(relative(RACINE, f)));

describe("portrait du fondateur : une image, une adresse", () => {
  it("les deux fichiers servis sont le même, octet pour octet", () => {
    const ancien = readFileSync(join(RACINE, "public/illustrations", ANCIENNE));
    const garde = readFileSync(join(RACINE, "public", WILLIAMS_PHOTO));
    expect(ancien.equals(garde)).toBe(true);
  });

  it("plus aucun fichier de src/ hors tests ne cite l'ancienne adresse", () => {
    expect(fichiersSrc.length).toBeGreaterThan(1000);
    const fautifs = fichiersSrc.filter((f) => readFileSync(f, "utf8").includes(ANCIENNE));
    expect(fautifs.map((f) => relative(RACINE, f))).toEqual([]);
  });

  it("le plan d'images cite la seule adresse gardée", () => {
    const portraits = PAGE_IMAGES_MANIFEST.flatMap((p) => p.images.map((i) => i.src)).filter((s) =>
      /home-founder-william|fondateur-portrait/.test(s),
    );
    expect(portraits.length).toBeGreaterThanOrEqual(2);
    expect([...new Set(portraits)]).toEqual([WILLIAMS_PHOTO]);
    expect(FICHES_HUB_STATIQUES[0]?.photo?.src).toBe(WILLIAMS_PHOTO);
  });

  it("le JSON-LD Person cite cette adresse, y compris sur la page presse", () => {
    const image = buildPersonWilliamsJsonLd("fr").image as { contentUrl: string };
    expect(image.contentUrl).toBe(WILLIAMS_PHOTO_URL);
    const presse = readFileSync(join(SRC, "app/[locale]/presse/page.tsx"), "utf8");
    expect(presse.includes("home-founder-william")).toBe(false);
    expect(presse.includes("image: WILLIAMS_PHOTO_URL,")).toBe(true);
  });
});
