import { altCarte } from "@/lib/images/cartes";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

import { PAGE_IMAGES_MANIFEST } from "@/lib/seo/page-images";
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

// Images du manifeste dont l'alt est réécrit en V8 (alt = ce qu'on voit, ≤ 125 car.).
const IMAGES_V8 = [
  "/illustrations/a-propos/valeurs",
  "/illustrations/a-propos/closing",
  "/illustrations/axion-ia-williams-jullin-fondateur-portrait",
  "/illustrations/secteurs/btp_immobilier",
  "/illustrations/secteurs/commerce_retail",
  "/illustrations/secteurs/sante_medecine",
  "/illustrations/secteurs/industrie_logistique",
  "/illustrations/secteurs/comptabilite_finance",
  "/illustrations/formations/fiches/ia-pour-la-sante/card",
  "/illustrations/formations/fiches/ia-pour-le-btp/card",
  "/illustrations/formations/fiches/ia-pour-l-immobilier/card",
  "/illustrations/formations/fiches/ia-pour-le-commerce/card",
  "/illustrations/formations/fiches/ia-pour-l-hotellerie-restauration/card",
  "/illustrations/formations/fiches/ia-pour-l-industrie/card",
  "/illustrations/formations/fiches/ia-pour-le-transport-logistique/card",
  "/illustrations/formations/fiches/ia-pour-la-banque-assurance/card",
  "/illustrations/cas-concrets-mid-1",
  "/illustrations/home-bandeau-team",
  "/illustrations/formations/formateur-ia-claude-atelier-pme",
  "/illustrations/formations/equipe-pme-formation-ia-atelier-pratique",
  "/illustrations/formations/salle-formation-ia-entreprise-sur-site",
  "/illustrations/formations/bilan-formation-ia-equipe-autonome",
  "/illustrations/formation-claude-team-quadriptyque",
  "/illustrations/william-fondateur-formateur-ia-axion-ia",
  "/illustrations/home-hero-equipe",
  "/illustrations/methodologie-audit-ia-8-etapes-v5",
  "/illustrations/audit-segments-entreprise-v2",
  "/illustrations/implementation-piliers-axion-ia",
  "/illustrations/william-fondateur-axion-ia",
  "/illustrations/secteurs/artisanat_services",
  "/illustrations/secteurs/juridique",
  "/illustrations/secteurs/restauration_hotellerie",
  "/illustrations/roi/hero",
  "/illustrations/roi/banner",
  "/illustrations/secteurs/rh_recrutement",
  "/illustrations/secteurs/collectivites_public",
  "/illustrations/faq/hub",
  "/illustrations/faq/topics",
  "/illustrations/faq/general",
  "/illustrations/faq/interventions",
  "/illustrations/faq/implementation",
  "/illustrations/faq/audit",
  "/illustrations/faq/pricing",
  "/illustrations/faq/process",
  "/illustrations/faq/sites-web",
  "/illustrations/faq/un-a-un",
  "/illustrations/methodologie-demarche",
  "/illustrations/methodologie-terrain",
  "/illustrations/centre-aide-hero",
  "/illustrations/comparaisons-mid-1",
  "/illustrations/stack-ia-closing",
  "/illustrations/guide-ia/guide-ia-entreprise-2026-couverture",
  "/illustrations/guide-ia/guide-ia-entreprise-2026-page-05-essentiel",
  "/illustrations/guide-ia/guide-ia-entreprise-2026-page-15-usages-par-fonction",
  "/illustrations/guide-ia/guide-ia-entreprise-2026-page-27-gouvernance",
  "/illustrations/memo-isere/candidature-commercial-ia-sans-cv-mobile-axion-ia",
];
const SANS_EXTENSION = (src: string) => src.replace(/\.(avif|png|webp)$/, "");
// Pages où l'alt est gardé exprès : portrait testé « unique » (D1), libellés Qualiopi (D2).
const VERROUILLEES = [
  "/equipe/williams",
  "/cas-concrets",
  "/certification-qualiopi",
  // gabarit des pages secteur : un test exige « collaborateurs d'Axion-IA » dans le portrait
  /^\/secteurs\/[a-z_]+$/,
  /^\/implementation\/(agents|ia-custom|processus|structuration|integrations|documents|crm-erp|chatbot)$/,
];
const verrouillee = (path: string) =>
  VERROUILLEES.some((v) => (typeof v === "string" ? v === path : v.test(path)));

describe("V8 · alt des images du manifeste", () => {
  const rendues = PAGE_IMAGES_MANIFEST.flatMap((p) =>
    p.images
      .filter((i) => IMAGES_V8.includes(SANS_EXTENSION(i.src)))
      .map((i) => ({ path: p.path, stem: SANS_EXTENSION(i.src), alt: i.altFr })),
  ).filter(
    (r) =>
      !verrouillee(r.path) ||
      !/axion-ia-williams-jullin-fondateur-portrait|formations\/(?!fiches)/.test(r.stem),
  );

  it("couvre les 56 images retenues", () => {
    const vues = new Set(rendues.map((r) => r.stem));
    for (const stem of IMAGES_V8) expect(vues.has(stem), stem).toBe(true);
  });

  it("chaque alt est descriptif, ≤ 125 caractères, sans mot interdit", () => {
    for (const r of rendues) {
      expect(r.alt.length, `${r.path} ${r.stem}`).toBeGreaterThan(20);
      expect(r.alt.length, `${r.path} ${r.stem}`).toBeLessThanOrEqual(125);
      for (const m of MOTS_INTERDITS) expect(r.alt, `${r.path} ${r.stem}`).not.toMatch(m);
    }
  });

  it("une image = un alt sur toutes les pages non verrouillées", () => {
    const parImage = new Map<string, Set<string>>();
    for (const r of rendues) {
      if (verrouillee(r.path)) continue;
      parImage.set(r.stem, (parImage.get(r.stem) ?? new Set()).add(r.alt));
    }
    for (const [stem, alts] of parImage) expect(alts.size, stem).toBe(1);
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

// V8 : l'alt SERVI par la page égale l'alt du manifeste (JSON-LD, sitemap images).
// Le test ne lit plus seulement le manifeste : il lit le texte écrit dans chaque page.
describe("V8 · l'alt rendu par les pages = l'alt du manifeste", () => {
  const lire = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
  const altManifeste = (path: string, stem: string): string => {
    const page = PAGE_IMAGES_MANIFEST.find((p) => p.path === path);
    const img = page?.images.find((i) => SANS_EXTENSION(i.src) === stem);
    if (!img) throw new Error(`absent du manifeste : ${path} ${stem}`);
    return img.altFr;
  };
  // [fichier de la page, chemin du manifeste, image]
  const CAS: ReadonlyArray<readonly [string, string, string]> = [
    ["src/app/[locale]/a-propos/page.tsx", "/a-propos", "/illustrations/a-propos/valeurs"],
    ["src/app/[locale]/a-propos/page.tsx", "/a-propos", "/illustrations/a-propos/closing"],
    [
      "src/app/[locale]/cas-concrets/page.tsx",
      "/cas-concrets",
      "/illustrations/cas-concrets-mid-1",
    ],
    ["src/app/[locale]/centre-aide/page.tsx", "/centre-aide", "/illustrations/centre-aide-hero"],
    [
      "src/app/[locale]/comparaisons/page.tsx",
      "/comparaisons",
      "/illustrations/comparaisons-mid-1",
    ],
    [
      "src/app/[locale]/methodologie/page.tsx",
      "/methodologie",
      "/illustrations/methodologie-demarche",
    ],
    [
      "src/app/[locale]/methodologie/page.tsx",
      "/methodologie",
      "/illustrations/methodologie-terrain",
    ],
    ["src/app/[locale]/stack-ia/page.tsx", "/stack-ia", "/illustrations/stack-ia-closing"],
    [
      "src/app/[locale]/_accueil/contenu.ts",
      "/",
      "/illustrations/axion-ia-williams-jullin-fondateur-portrait",
    ],
    [
      "src/app/[locale]/presse/page.tsx",
      "/presse",
      "/illustrations/axion-ia-williams-jullin-fondateur-portrait",
    ],
    [
      "src/components/services/sites-web/SitesWebLandingPage.tsx",
      "/sites-web-augmentes",
      "/illustrations/axion-ia-williams-jullin-fondateur-portrait",
    ],
    [
      "src/components/services/sites-web/SitesWebLandingPage.tsx",
      "/sites-web-augmentes",
      "/illustrations/home-bandeau-team",
    ],
  ];
  it.each(CAS)("%s (%s %s) écrit l'alt du manifeste", (fichier, path, stem) => {
    const alt = altManifeste(path, stem);
    expect(lire(fichier)).toContain(JSON.stringify(alt).slice(1, -1).replace(/\\"/g, '"'));
  });

  it("a-propos : plus de « cabinet » dans le texte servi des deux images", () => {
    const src = lire("src/app/[locale]/a-propos/page.tsx");
    expect(src).not.toContain("un cabinet IA opérationnel en activité");
  });
});
