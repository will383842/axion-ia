/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Lot « Mise en situation » (8 images Williams Jullin) du semeur de la banque
// d'images. Le semeur est du CJS pur exécuté dans le conteneur : on l'importe ici
// avec un faux client Prisma en mémoire (aucune base).

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { lireFaqFiche } from "../services/image-faq.service";
import { liensDeFiche } from "../services/image-liens.service";

const require_ = createRequire(import.meta.url);
const RACINE = process.cwd();
const seed = require_(join(RACINE, "scripts", "seed-images.cjs")) as {
  geometrie: (w: number, h: number) => { orientation: string; aspectRatio: string };
  semerFiches: (
    db: unknown,
    fiches: unknown[],
    journal?: { log: () => void; error: () => void },
  ) => Promise<{ crees: number; ignores: number; erreurs: number; attente: number }>;
  lireFiches: () => Fiche[];
};

type Fiche = {
  slug: string;
  module: string;
  width: number;
  height: number;
  credit: string;
  copyright: string;
  fiche: Record<string, unknown> & { metaTitle: string; caption: string };
};

const FICHES = seed.lireFiches();
const SOURCE = readFileSync(join(RACINE, "scripts", "seed-images.cjs"), "utf8");
const ENRICH = readFileSync(join(RACINE, "scripts", "enrich-images.cjs"), "utf8");
const MUET = { log: () => undefined, error: () => undefined };

/** Faux client Prisma : tables en mémoire, assez fidèle pour les appels du lot. */
function fauxClient() {
  type Ligne = Record<string, any>;
  const images: Ligne[] = [];
  const traductions: Ligne[] = [];
  let n = 0;
  const db = {
    images,
    traductions,
    imageAsset: {
      findUnique: async ({ where }: { where: any }) =>
        images.find((i) => i.slug === where.slug) ?? null,
      create: async ({ data }: { data: any }) => {
        const { translations, ...asset } = data;
        const ligne = { id: `img-${++n}`, ...asset };
        images.push(ligne);
        if (translations?.create) traductions.push({ imageId: ligne.id, ...translations.create });
        return ligne;
      },
    },
    imageAssetTranslation: {
      findUnique: async ({ where }: { where: any }) =>
        traductions.find(
          (t) =>
            t.imageId === where.imageId_languageCode.imageId &&
            t.languageCode === where.imageId_languageCode.languageCode,
        ) ?? null,
      create: async ({ data }: { data: any }) => {
        traductions.push(data);
        return data;
      },
    },
  };
  return db;
}

/** Même sélection que `whereClause` de enrich-images.cjs : aucune FR avec metaTitle. */
function seraitEnrichie(db: ReturnType<typeof fauxClient>, imageId: string): boolean {
  return !db.traductions.some(
    (t) => t.imageId === imageId && t.languageCode === "fr" && t.metaTitle !== null,
  );
}

describe("lot Mise en situation — données", () => {
  it("lit bien les 7 fiches", () => {
    expect(FICHES).toHaveLength(7);
    expect(new Set(FICHES.map((f) => f.slug)).size).toBe(7);
  });

  it("aucune légende ne commence par « Mise en situation » et chacune tient dans la colonne", () => {
    for (const f of FICHES) {
      expect(/^\s*Mise en situation/i.test(f.fiche.caption)).toBe(false);
      expect(f.fiche.caption.length).toBeLessThanOrEqual(500);
    }
  });
});

describe("(2) enrich-images.cjs n'enrichit jamais ces 8 images", () => {
  it("le filtre de l'enrichissement exclut toute image dont la fiche FR a un metaTitle", () => {
    expect(ENRICH).toMatch(
      /NOT:\s*\{\s*translations:\s*\{\s*some:\s*\{\s*languageCode:\s*"fr",\s*metaTitle:\s*\{\s*not:\s*null\s*\}\s*\}\s*\}\s*\}/,
    );
  });

  it("après semis, aucune des 8 n'est sélectionnable par l'enrichissement", async () => {
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, FICHES, MUET);
    expect(bilan).toEqual({ crees: 7, ignores: 0, erreurs: 0, attente: 0 });
    for (const img of db.images) {
      expect(seraitEnrichie(db, img.id), img.slug).toBe(false);
    }
    // Garde-fou du faux : une image sans metaTitle, elle, serait bien sélectionnée.
    db.traductions[0]!.metaTitle = null;
    expect(seraitEnrichie(db, db.images[0]!.id)).toBe(true);
  });

  it("chaque metaTitle est non vide et tient dans la colonne (255)", () => {
    for (const f of FICHES) {
      expect(f.fiche.metaTitle.trim().length).toBeGreaterThan(0);
      expect(f.fiche.metaTitle.length).toBeLessThanOrEqual(255);
    }
  });
});

describe("(1) textes de la fiche posés à la création, lus depuis fiches.json", () => {
  it("la traduction FR reprend les textes tels quels", async () => {
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      const tr = db.traductions.find((t) => t.imageId === img.id)!;
      for (const k of [
        "title",
        "alt",
        "caption",
        "description",
        "aiSummary",
        "metaTitle",
        "metaDescription",
        "ogTitle",
        "ogDescription",
        "embedTitle",
      ]) {
        expect(tr[k], `${f.slug}.${k}`).toBe(f.fiche[k]);
      }
      expect(tr.isPublished).toBe(true);
      expect(img.keywordsPrimary).toBe(f.fiche.keywordsPrimary);
      expect(img.keywordsSecondary).toEqual(f.fiche.keywordsSecondary);
      expect(img.photographerName).toBeNull();
      expect(img.copyrightHolder).toBe(f.copyright);
    }
  });

  it("aucun texte de fiche n'est recopié en dur dans le semeur", () => {
    for (const f of FICHES) expect(SOURCE).not.toContain(f.fiche.metaTitle);
  });

  it("faq et liens sont posés à la création, et les lecteurs de la page les acceptent", async () => {
    const schema = readFileSync(join(RACINE, "prisma", "schema.prisma"), "utf8");
    const bloc = /model ImageAssetTranslation \{[\s\S]*?\n\}/.exec(schema)![0];
    expect(bloc).toMatch(/\bfaq\s+Json\?/);
    expect(bloc).toMatch(/\bliens\s+Json\?/);
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      const tr = db.traductions.find((x) => x.imageId === img.id)!;
      expect(tr.faq).toEqual(f.fiche.faq);
      expect(tr.liens).toEqual(f.fiche.liens);
      expect(lireFaqFiche(tr.faq), `${f.slug} : faq refusée par lireFaqFiche`).not.toBeNull();
      expect(liensDeFiche(tr.liens, "fr").length, `${f.slug} : liens`).toBe(
        (f.fiche.liens as string[]).length,
      );
    }
  });
});

describe("(3) dimensions réelles", () => {
  it("largeur, hauteur, orientation et ratio viennent du fichier", async () => {
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      expect([img.width, img.height]).toEqual([f.width, f.height]);
      expect(img.orientation).toBe("portrait");
      expect(img.aspectRatio.length).toBeLessThanOrEqual(10);
    }
    expect(db.images.find((i) => i.width === 1122)!.aspectRatio).toBe("4:5");
  });

  it("geometrie : carré, paysage, portrait", () => {
    expect(seed.geometrie(1200, 1200)).toEqual({ orientation: "square", aspectRatio: "1:1" });
    expect(seed.geometrie(1920, 1080)).toEqual({ orientation: "landscape", aspectRatio: "16:9" });
    expect(seed.geometrie(1000, 1500)).toEqual({ orientation: "portrait", aspectRatio: "2:3" });
  });

  it("les images existantes gardent leurs dimensions déduites du slug", () => {
    expect(SOURCE).toMatch(/const dims = DIMENSIONS\[imageType\];/);
  });
});

describe("(4) isAiGenerated", () => {
  it("vaut true à la création", async () => {
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    expect(db.images.every((i) => i.isAiGenerated === true)).toBe(true);
    expect(db.images.every((i) => i.sourceType !== "ai_generated")).toBe(true);
  });

  it("aucun consommateur public ne lit le drapeau", () => {
    for (const f of [
      "src/app/[locale]/galerie/[slug]/page.tsx",
      "src/server/image-bank/services/image-seo.service.ts",
    ]) {
      expect(readFileSync(join(RACINE, f), "utf8")).not.toMatch(/isAiGenerated/);
    }
  });
});

describe("(5) la légende s'affiche toujours sous l'image", () => {
  const PAGE = readFileSync(join(RACINE, "src/app/[locale]/galerie/[slug]/page.tsx"), "utf8");
  const figcaption = /<figcaption[\s\S]*?<\/figcaption>/.exec(PAGE)![0];

  it("rendue dès que `caption` existe, sans condition de locale ni de seuil", () => {
    expect(figcaption).toMatch(/\{tr\.caption && \(/);
    // La légende reste entière : sans mention elle est rendue telle quelle, avec
    // « Mise en situation » la mention est rendue puis le reste du texte.
    expect(figcaption).toMatch(/\) : \(\s*tr\.caption\s*\)/);
    expect(figcaption).toMatch(/tr\.caption\.match\(\/\^Mise en situation/);
    expect(figcaption).toMatch(/tr\.caption\.replace\(\/\^Mise en situation/);
  });

  it("jamais masquée (hidden, sr-only, opacity-0, display:none)", () => {
    expect(figcaption).not.toMatch(/hidden|sr-only|opacity-0|invisible|display:\s*none/);
  });

  it("couleur de texte par défaut (contraste AA du thème), pas de gris clair", () => {
    const ligne = /<span className="[^"]*italic[^"]*">/.exec(figcaption)![0];
    expect(ligne).not.toMatch(/text-(fg-muted|gray|slate|zinc|neutral)|opacity-/);
  });
});

describe("(6) un slug déjà en base n'est jamais republié", () => {
  it("une image dépubliée reste intacte, et rien n'est réécrit", async () => {
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    const cible = db.images[0]!;
    const tr = db.traductions.find((t) => t.imageId === cible.id)!;
    cible.isActive = false;
    tr.isPublished = false;
    tr.title = "Titre retouché à la main";
    const avant = JSON.stringify([db.images, db.traductions]);
    const bilan = await seed.semerFiches(db, FICHES, MUET);
    expect(bilan).toEqual({ crees: 0, ignores: 7, erreurs: 0, attente: 0 });
    expect(JSON.stringify([db.images, db.traductions])).toBe(avant);
    expect(cible.isActive).toBe(false);
    expect(tr.isPublished).toBe(false);
  });

  it("le lot n'ajoute aucun bloc `update` au semeur (verrou GEO-089)", () => {
    const lot = SOURCE.slice(
      SOURCE.indexOf("async function semerFiches"),
      SOURCE.indexOf("async function main"),
    );
    expect(lot).not.toMatch(/\bupdate:|\.upsert\(|\.update\(/);
  });
});

describe("le semeur trouve ses données dans le conteneur", () => {
  it("le workflow copie fiches.json à côté du script, sous le nom lu par le semeur", () => {
    const wf = readFileSync(join(RACINE, ".github/workflows/image-bank-seed.yml"), "utf8");
    expect(wf).toContain("docs/image-bank/williams/fiches.json");
    expect(wf).toContain("/tmp/fiches-williams-8.json");
    expect(SOURCE).toContain('"fiches-williams-8.json"');
  });

  it("docs/ reste hors de l'image : c'est la raison de la copie explicite", () => {
    expect(readFileSync(join(RACINE, ".dockerignore"), "utf8")).toMatch(/^docs$/m);
  });
});
