import { altCarte } from "@/lib/images/cartes";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { AFFICHES } from "@/content/affiches";
import { DESSINS_CATALOGUE } from "@/content/catalogue-dessins";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { WILLIAMS_PHOTO } from "@/lib/seo/williams-person";
import { ALT_SECTEUR_FR } from "@/content/secteurs/alt-secteurs";
import { FORMATIONS_V2 } from "@/content/formations/catalog-v2";
import { FORMATION_CARD_PHOTOS } from "@/content/formations/catalog-v2-photos";
import { getFormationImage } from "@/content/formations/catalog-v2-facts";

// V8 (images des pages) : alt des cartes de formation = description française
// de l'image, ≤ 125 caractères, sans mot interdit, sans crédit anglais.
// Mots interdits de la vague V8, valables pour TOUT alt de ce lot.
const MOTS_INTERDITS = [
  /\bgrenoble\b/i,
  /\bfreelance\b/i,
  /générée? par (l['’ ]?)?IA/i,
  /aucun gain garanti/i,
  /appel de cadrage/i,
  /son équipe/i,
  /cabinet/i,
  /photo\b/i,
];

const INTERDITS = [
  /photo/i,
  /générée par/i,
  /cabinet/i,
  /\bgrenoble\b/i,
  /€|%/,
  /garanti/i,
  /\bclients?\b|témoignage|\bavis\b/i,
  /Axion[ -]IA/,
];

describe("V8 · alt des cartes de formation", () => {
  const entrees = Object.entries(FORMATION_CARD_PHOTOS);

  it("couvre les 22 cartes", () => {
    expect(entrees).toHaveLength(22);
  });

  it.each(entrees)("%s : alt français descriptif, borné", (slug, photo) => {
    expect(photo.altFr.length).toBeGreaterThan(20);
    expect(photo.altFr.length).toBeLessThanOrEqual(125);
    expect(photo.altFr).not.toMatch(/\\|\(|\)/);
    for (const m of INTERDITS) expect(photo.altFr).not.toMatch(m);
    for (const m of MOTS_INTERDITS) expect(photo.altFr).not.toMatch(m);
    // l'alt anglais du photographe ne fuit plus dans l'alt servi
    expect(photo.altFr).not.toBe(photo.alt);
    expect(photo.alt.endsWith("\\")).toBe(false);
    void slug;
  });

  it("la fiche sert l'alt français seul (sans titre, sans anglais)", () => {
    for (const f of FORMATIONS_V2) {
      const photo = FORMATION_CARD_PHOTOS[f.slugFr];
      if (!photo || f.imageSrc) continue;
      expect(getFormationImage(f).altFr).toBe(f.imageAltFr ?? photo.altFr);
    }
  });
});

describe("V8 · alt des aperçus /appel et /guide-ia", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  it("/appel et /guide-ia déclarent l'alt retenu", () => {
    // Lot 4 : l'alt est celui de la carte du système d'images (il dit ce qu'on voit).
    expect(lire("src/app/[locale]/appel/page.tsx")).toContain('partageCarte("diagnostic-ia"');
    expect(lire("src/app/[locale]/guide-ia/page.tsx")).toContain('partageCarte("guide-ia"');
    expect(altCarte("diagnostic-ia")).toContain("Parlons de votre projet IA");
    expect(altCarte("guide-ia")).toContain("Guide PDF");
  });
});

describe("V8 · alt des images du manifeste", () => {
  const rendues = PAGE_IMAGES_MANIFEST.flatMap((p) =>
    p.images.map((i) => ({ path: p.path, src: i.src, alt: i.altFr })),
  );

  it("couvre les images déclarées : 26, plus les affiches, leur vue d'ensemble et les dessins", () => {
    const dessins = Object.keys(DESSINS_CATALOGUE).length;
    expect(rendues).toHaveLength(26 + AFFICHES.length + 1 + dessins);
  });

  it("chaque alt est descriptif, ≤ 125 caractères, sans mot interdit", () => {
    for (const r of rendues) {
      expect(r.alt.length, `${r.path} ${r.src}`).toBeGreaterThan(20);
      expect(r.alt.length, `${r.path} ${r.src}`).toBeLessThanOrEqual(125);
      for (const m of MOTS_INTERDITS) expect(r.alt, `${r.path} ${r.src}`).not.toMatch(m);
    }
  });

  // Une image = un alt sur toutes les pages. Seule exception : le portrait du fondateur
  // (`WILLIAMS_PHOTO`), qui a droit à un alt PAR PAGE. Il est au plan de plusieurs pages sous une
  // seule adresse, et `formations-listing-titres-et-alts-fondateur.spec.ts` exige que ses textes
  // soient tous différents. Deux alts sur la MÊME page restent refusés, même pour lui.
  const imagesAPlusieursAlts = (
    images: ReadonlyArray<{ path: string; src: string; alt: string }>,
  ) => {
    const parImage = new Map<string, Set<string>>();
    for (const r of images) {
      const stem = r.src.replace(/\.(avif|png|webp)$/, "");
      const cle = r.src === WILLIAMS_PHOTO ? `${stem} sur ${r.path}` : stem;
      parImage.set(cle, (parImage.get(cle) ?? new Set()).add(r.alt));
    }
    return [...parImage].filter(([, alts]) => alts.size > 1).map(([cle]) => cle);
  };

  it("une image = un alt sur toutes les pages (portrait du fondateur : un alt par page)", () => {
    expect(imagesAPlusieursAlts(rendues)).toEqual([]);
  });

  it("toute autre image à deux alts reste refusée", () => {
    const deuxPages = (src: string) => [
      { path: "/a", src, alt: "Premier texte" },
      { path: "/b", src, alt: "Second texte" },
    ];
    const autres = [...new Set(rendues.map((r) => r.src))].filter((s) => s !== WILLIAMS_PHOTO);
    expect(autres.length).toBeGreaterThan(10);
    for (const src of autres) expect(imagesAPlusieursAlts(deuxPages(src)), src).toHaveLength(1);
    // L'exception vaut pour l'adresse exacte du portrait, pas pour l'ancienne ni pour une voisine.
    for (const src of [
      "/illustrations/home-founder-william.avif",
      WILLIAMS_PHOTO.replace(/\.avif$/, ".webp"),
    ])
      expect(imagesAPlusieursAlts(deuxPages(src)), src).toHaveLength(1);
    expect(imagesAPlusieursAlts(deuxPages(WILLIAMS_PHOTO))).toEqual([]);
    const memePage = deuxPages(WILLIAMS_PHOTO).map((r) => ({ ...r, path: "/a" }));
    expect(imagesAPlusieursAlts(memePage)).toHaveLength(1);
  });

  it("les 10 photos de secteurs : alt unique, sans mot interdit", () => {
    expect(Object.keys(ALT_SECTEUR_FR)).toHaveLength(10);
    for (const alt of Object.values(ALT_SECTEUR_FR)) {
      expect(alt.length).toBeLessThanOrEqual(125);
      for (const m of MOTS_INTERDITS) expect(alt).not.toMatch(m);
    }
  });
});

describe("V8 · le script de curation garde les alt français", () => {
  const script = readFileSync(
    join(process.cwd(), "scripts/curate-formations-cards-unsplash.mjs"),
    "utf8",
  );
  it("relit les altFr existants et les réécrit (jamais effacés)", () => {
    expect(script).toContain("loadExistingAltFr");
    expect(script).toContain("EXISTING_ALT_FR.get(s.slot)");
    expect(script).toMatch(/altFr: \$\{JSON\.stringify\(c\.altFr\)\}/);
    expect(script).toContain("altFr: string;");
  });
  it("la regex de relecture retrouve les 22 textes du fichier actuel", () => {
    const re = /"([a-z0-9-]+)":\s*\{[^}]*?altFr:\s*("(?:[^"\\]|\\.)*")/g;
    const txt = readFileSync(
      join(process.cwd(), "src/content/formations/catalog-v2-photos.ts"),
      "utf8",
    );
    const trouves = new Map<string, string>();
    for (const m of txt.matchAll(re)) trouves.set(m[1]!, JSON.parse(m[2]!) as string);
    expect(trouves.size).toBe(22);
    for (const [slug, photo] of Object.entries(FORMATION_CARD_PHOTOS))
      expect(trouves.get(slug)).toBe(photo.altFr);
    expect(script).toContain(String.raw`/"([a-z0-9-]+)":\s*\{[^}]*?altFr:\s*("(?:[^"\\]|\\.)*")/g`);
  });
});

// L'égalité « alt rendu par la page = alt du manifeste » est contrôlée sur le rendu réel par
// `images-declarees-dans-la-page.spec.tsx`.
describe("V8 · a-propos", () => {
  it("plus de « cabinet » dans le texte servi des deux images", () => {
    const src = readFileSync(join(process.cwd(), "src/app/[locale]/a-propos/page.tsx"), "utf8");
    expect(src).not.toContain("un cabinet IA opérationnel en activité");
  });
});
