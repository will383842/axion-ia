/**
 * IMAGES-125 — une photo Unsplash ne sort jamais sous la licence d'Axion-IA.com.
 *
 * La liste des photos Unsplash est reconstruite ICI, à partir des sources (fichiers de crédit et
 * objets de `src/content` qui nomment un profil unsplash.com), sans passer par le module que le
 * site utilise : une source oubliée par ce module fait rougir.
 */
import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { estFichierFaitParIa } from "@/content/galerie/images-ia";
import { estFichierPhotoDuFondateur } from "@/content/galerie/photos-fondateur";
import { estImageUnsplash } from "@/lib/images/photos-unsplash-locales";
import { champsImageJsonLd } from "@/lib/images/image-json-ld";
import { buildImageGraphJsonLd, buildPageImageGraphJsonLd, SITE_URL } from "@/lib/seo";
import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
import { estUrlPhotoUnsplash } from "@/lib/images/photo-unsplash";
import { urlContactLicenceImages, urlLicenceDesImages } from "@/lib/licence-images";

const LICENCE_UNSPLASH = "https://unsplash.com/license";
const LICENCE_CC = "https://creativecommons.org/licenses/by/4.0/";
const DU_PHOTOGRAPHE = ["creator", "copyrightHolder", "copyrightNotice"] as const;

/**
 * Aucun droit d'Axion : licence et page de licence d'Unsplash, et les champs d'auteur, s'ils sont
 * là, nomment le seul photographe du `creditText`. Photographe inconnu : champs absents.
 */
function sansDroitDAxion(n: Record<string, unknown>): boolean {
  if (n["license"] !== LICENCE_UNSPLASH || n["acquireLicensePage"] !== LICENCE_UNSPLASH) {
    return false;
  }
  if (/axion-ia\.com/i.test(String(n["acquireLicensePage"]))) return false;
  const credit = String(n["creditText"]);
  if (credit === "Unsplash") return DU_PHOTOGRAPHE.every((cle) => !(cle in n));
  const nom = /^Photo ?: (.+) \/ Unsplash$/.exec(credit)?.[1];
  if (!nom) return false;
  return DU_PHOTOGRAPHE.every((cle) => {
    if (!(cle in n)) return true;
    const texte = JSON.stringify(n[cle]);
    if (/axion|#organization/i.test(texte)) return false;
    if (cle === "copyrightNotice") return n[cle] === `© ${nom}`;
    const p = n[cle] as Record<string, unknown>;
    return p["@type"] === "Person" && p["name"] === nom;
  });
}

/** Dossier public des copies locales, par fichier de crédit indexé par emplacement. */
const DOSSIERS: Readonly<Record<string, string>> = {
  ABOUT_PHOTO_CREDITS: "a-propos",
  FAQ_PHOTO_CREDITS: "faq",
  HOME_PHOTO_CREDITS: "home",
  ROI_PHOTO_CREDITS: "roi",
  SECTOR_PHOTO_CREDITS: "secteurs",
};

/** Tous les modules de `src/content` qui peuvent porter un crédit Unsplash. */
function fichiersContenu(dossier: string): string[] {
  return readdirSync(dossier, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) return e.name === "__tests__" ? [] : fichiersContenu(p);
    return /(photos|unsplash|cas-usage|catalog-v2)[^/]*(?<!\.(spec|test))\.ts$/.test(p) ? [p] : [];
  });
}

async function photosDesSources(): Promise<Set<string>> {
  const trouvees = new Set<string>();
  const vus = new Set<unknown>();
  const parcourir = (v: unknown): void => {
    if (!v || typeof v !== "object" || vus.has(v)) return;
    vus.add(v);
    const o = v as Record<string, unknown>;
    const src = o["src"] ?? o["imageSrc"];
    if (typeof src === "string" && JSON.stringify(o).includes("unsplash.com/")) {
      // Une offre ou une formation entière contient aussi des URL : on exige un crédit direct.
      const credit = (o["credit"] ?? o["imageCredit"]) as { url?: string } | undefined;
      const direct = o["photographerUrl"] ?? credit?.url;
      if (typeof direct === "string") trouvees.add(src);
    }
    Object.values(o).forEach(parcourir);
  };

  for (const fichier of fichiersContenu(path.join(process.cwd(), "src/content"))) {
    const contenu = (await import(/* @vite-ignore */ fichier)) as Record<string, unknown>;
    for (const [nom, valeur] of Object.entries(contenu)) {
      const dossier = DOSSIERS[nom];
      if (dossier) {
        for (const slot of Object.keys(valeur as object)) {
          trouvees.add(`/illustrations/${dossier}/${slot}.avif`);
          // `/secteurs` sert les mêmes photos en WebP.
          if (dossier === "secteurs") trouvees.add(`/refonte/secteurs/${slot}-1200.webp`);
        }
      }
      parcourir(valeur);
    }
  }
  return trouvees;
}

const sources = await photosDesSources();
const estUnsplash = (src: string) =>
  sources.has(src) ||
  src.startsWith("/illustrations/formations/fiches/") ||
  estUrlPhotoUnsplash(src);
const declarees = PAGE_IMAGES_MANIFEST.flatMap((p) => p.images);

describe("IMAGES-125 — licence des photos Unsplash", () => {
  it("garde anti-test-vide : les sources et le manifeste sont peuplés", () => {
    for (const src of [
      "/illustrations/faq/hub.avif",
      "/illustrations/home/audience-01-tpe.avif",
      "/illustrations/centre-aide-hero.avif",
      "/illustrations/visibilite/page-dediee-entreprise-secteur-visibilite-axion-ia.avif",
      "/illustrations/secteurs/juridique.avif",
    ]) {
      expect(sources.has(src), src).toBe(true);
    }
    expect(declarees.filter((i) => estUnsplash(i.src))).toHaveLength(10);
  });

  it("reconnaît les fiches de formation et les photos de `/refonte/secteurs/`", () => {
    for (const src of [
      "/illustrations/formations/fiches/ia-pour-la-sante/card.avif",
      "/illustrations/formations/fiches/fichier-sans-credit/cas-1.webp",
      "/refonte/secteurs/juridique-1200.webp",
      "/refonte/secteurs/juridique-640.webp",
    ]) {
      expect(estImageUnsplash(src), src).toBe(true);
    }
    expect(estImageUnsplash("/refonte/secteurs/nuit-d.svg")).toBe(false);
    expect(estImageUnsplash("/illustrations/formations/salle.avif")).toBe(false);
  });

  it('toute image Unsplash déclarée porte `origin: "unsplash"`, et elle seule', () => {
    const fautes = declarees.filter((i) => (i.origin === "unsplash") !== estUnsplash(i.src));
    expect([...new Set(fautes.map((i) => i.src))]).toEqual([]);
  });

  it.each(["fr", "en"] as const)("JSON-LD %s : licence Unsplash, aucun droit d'Axion", (locale) => {
    const fautes: string[] = [];
    for (const page of PAGE_IMAGES_MANIFEST) {
      const graphe = buildPageImageGraphJsonLd({ locale, path: page.path });
      for (const [i, noeud] of (graphe?.["@graph"] ?? []).entries()) {
        if (!estUnsplash(page.images[i]!.src)) continue;
        const n = noeud as Record<string, unknown>;
        const juste = /Unsplash$/.test(String(n["creditText"])) && sansDroitDAxion(n);
        if (!juste) fautes.push(`${page.path} ${page.images[i]!.src}`);
      }
    }
    expect(fautes).toEqual([]);
  });

  it("trois cas de droits dans le JSON-LD : Unsplash, fondateur, autre", () => {
    const attendue = (src: string) =>
      // IMAGES-153 : comme le fondateur, une image faite par IA ne déclare aucune licence.
      estUnsplash(src)
        ? LICENCE_UNSPLASH
        : estFichierFaitParIa(src)
          ? null
          : estFichierPhotoDuFondateur(src)
            ? urlLicenceDesImages()
            : LICENCE_CC;
    const cas = new Set<string | null>();
    const fautes: string[] = [];

    for (const page of PAGE_IMAGES_MANIFEST) {
      const graphe = buildPageImageGraphJsonLd({ locale: "fr", path: page.path });
      for (const [i, noeud] of (graphe?.["@graph"] ?? []).entries()) {
        const src = page.images[i]!.src;
        const licence = (noeud as Record<string, unknown>)["license"] ?? null;
        if (licence !== attendue(src)) fautes.push(`JSON-LD ${page.path} ${src}`);
        cas.add(licence as string | null);
      }
    }

    expect(fautes).toEqual([]);
    expect(cas).toEqual(new Set([LICENCE_UNSPLASH, LICENCE_CC, urlLicenceDesImages(), null]));
  });

  const noeud = (src: string) =>
    buildImageGraphJsonLd({ locale: "fr", images: [{ src, name: "n", alt: "a" }] })[
      "@graph"
    ][0] as Record<string, unknown>;

  it("nom connu : le photographe est auteur et titulaire, jamais Axion", () => {
    const n = noeud("/illustrations/secteurs/juridique.avif");
    const nom = /^Photo : (.+) \/ Unsplash$/.exec(String(n["creditText"]))![1]!;
    expect(n["creator"]).toEqual({ "@type": "Person", name: nom });
    expect(n["copyrightHolder"]).toEqual(n["creator"]);
    expect(n["copyrightNotice"]).toBe(`© ${nom}`);
    expect(n["acquireLicensePage"]).toBe(LICENCE_UNSPLASH);
  });

  it("nom inconnu : licence et page de licence seules", () => {
    const n = noeud("/illustrations/formations/fiches/fichier-sans-credit/cas-1.webp");
    expect(n).toMatchObject({
      license: LICENCE_UNSPLASH,
      acquireLicensePage: LICENCE_UNSPLASH,
      creditText: "Unsplash",
    });
    for (const cle of DU_PHOTOGRAPHE) expect(n).not.toHaveProperty(cle);
    expect(sansDroitDAxion(n)).toBe(true);
  });

  it("photo non Unsplash, portrait du fondateur, image faite par IA : droits inchangés", () => {
    const parSrc = (filtre: (src: string) => boolean) => declarees.find((i) => filtre(i.src))!.src;
    const organisation = {
      "@type": "Organization",
      "@id": `${SITE_URL}/#organization`,
      name: "Axion-IA.com",
    };

    const autre = noeud(
      parSrc((s) => !estUnsplash(s) && !estFichierPhotoDuFondateur(s) && !estFichierFaitParIa(s)),
    );
    expect(autre).toMatchObject({
      license: LICENCE_CC,
      creator: organisation,
      copyrightHolder: organisation,
      copyrightNotice: "© Axion-IA.com 2026 — CC BY 4.0",
    });

    const portrait = noeud(parSrc((s) => estFichierPhotoDuFondateur(s)));
    expect(portrait["license"]).toBe(urlLicenceDesImages());
    expect(portrait["acquireLicensePage"]).toBe(urlContactLicenceImages());
    expect(JSON.stringify(portrait)).not.toMatch(/creativecommons/i);
    expect(portrait["copyrightNotice"]).toBe("© Axion-IA.com 2026 — Tous droits réservés");

    const ia = noeud(parSrc((s) => estFichierFaitParIa(s)));
    expect(ia["creator"]).toEqual(organisation);
    for (const cle of ["license", "acquireLicensePage", "copyrightHolder", "copyrightNotice"]) {
      expect(ia).not.toHaveProperty(cle);
    }
  });

  it("photo de couverture non Unsplash : aucun champ de droits, même avec un nom resté en base", () => {
    const champs = champsImageJsonLd({
      src: "/images/a.jpg",
      alt: null,
      titre: "Titre",
      locale: "fr",
      photographerName: "Jeanne Martin",
      photographerUrl: "https://unsplash.com/@jeanne",
      siteUrl: SITE_URL,
    });
    expect(Object.keys(champs!).sort()).toEqual(["imageAlt", "imageUrl"]);
  });
});
