/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// Lot « banque 2026-12 » : fiches ajoutées par la voie « lot fiches » du semeur
// (création seule, aucun appel payant). Les données sont lues dans
// docs/image-bank/banque-2026-12/fiches.json, via SEED_FICHES_FILE.

import { createRequire } from "node:module";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { liensDeFiche } from "../services/image-liens.service";

const RACINE = process.cwd();
const CHEMIN = join(RACINE, "docs", "image-bank", "banque-2026-12", "fiches.json");
const SOURCE_BANQUE = JSON.parse(
  readFileSync(join(RACINE, "docs", "image-bank", "banque-2026-12", "source.json"), "utf8"),
) as { slug: string }[];
const RETIREES = [
  "axion-ia-home-bandeau-team",
  "axion-ia-home-hero-equipe",
  "axion-ia-journee-ia-gains-identifies-banniere",
  "axion-ia-journee-ia-gains-identifies-carre",
  // Retirées à la relecture : visages fabriqués et chiffres promis dans l'image (charte § 10, § 13.5),
  "axion-ia-bilan-formation-ia-equipe-autonome",
  "axion-ia-equipe-pme-formation-ia-atelier-pratique",
  "axion-ia-salle-formation-ia-entreprise-sur-site",
  // « A » dessiné à la place du logo (charte § 3),
  "axion-ia-automatisation-prospection-commerciale-rendez-vous",
  // mot « réseaux » dans l'image (charte § 13.5),
  "axion-ia-creation-contenus-reseaux-sociaux-ia",
  // logos noirs et rond : ni le logo officiel, ni un logo de marque (charte § 3).
  "axion-ia-logo-pilule-noir-orange",
  "axion-ia-logo-rond-noir-orange",
];

process.env.SEED_FICHES_FILE = CHEMIN;
const seed = createRequire(import.meta.url)(join(RACINE, "scripts", "seed-images.cjs")) as {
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
  copyright: string;
  fiche: Record<string, any>;
};
const FICHES = seed.lireFiches();
const MUET = { log: () => undefined, error: () => undefined };

function fauxClient() {
  const images: any[] = [];
  const traductions: any[] = [];
  let n = 0;
  return {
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
}

describe("lot banque 2026-12 : données", () => {
  it("lit le fichier du lot (SEED_FICHES_FILE), 28 fiches uniques", () => {
    expect(FICHES).toHaveLength(28);
    expect(new Set(FICHES.map((f) => f.slug)).size).toBe(28);
  });

  it("toute fiche correspond à une image de la source et à un fichier présent", () => {
    const connus = new Set(SOURCE_BANQUE.map((s) => s.slug));
    for (const f of FICHES) {
      expect(connus.has(f.slug), f.slug).toBe(true);
      expect(existsSync(join(RACINE, "public", "images", `${f.slug}.webp`)), f.slug).toBe(true);
    }
  });

  it("les 11 images retirées (portraits d'équipe, montant promis, visages fabriqués, logos non officiels) n'ont pas de fiche", () => {
    for (const s of RETIREES)
      expect(
        FICHES.some((f) => f.slug === s),
        s,
      ).toBe(false);
    expect(SOURCE_BANQUE.length - FICHES.length).toBe(RETIREES.length);
  });

  it("textes complets, bornés, sans mot interdit, avec « Axion-IA.com »", () => {
    const interdit =
      /!|réseau|générée? par IA|garanti|freelance|gratuit|indépendant|mise en relation|Grenoble|sans discussion|5 fois|€|\bprix\b|\d+ ?%/i;
    for (const { slug, fiche: f } of FICHES) {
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
        "keywordsPrimary",
      ]) {
        expect(typeof f[k] === "string" && f[k].trim().length > 0, `${slug}.${k}`).toBe(true);
        expect(f[k], `${slug}.${k}`).not.toMatch(interdit);
      }
      expect(f.metaTitle.length, slug).toBeLessThanOrEqual(65);
      expect(f.metaDescription.length, slug).toBeLessThanOrEqual(160);
      expect(f.caption.length, slug).toBeLessThanOrEqual(500);
      expect(JSON.stringify(f), slug).not.toMatch(/Axion-IA(?!\.com)(?!\s*SAS)/);
      expect(liensDeFiche(f.liens, "fr").length, slug).toBe(f.liens.length);
    }
  });
});

describe("lot banque 2026-12 : semis en création seule", () => {
  it("crée tout, pose metaTitle (aucune sélection par l'enrichissement payé) et dimensions réelles", async () => {
    const db = fauxClient();
    const bilan = await seed.semerFiches(db, FICHES, MUET);
    expect(bilan).toEqual({ crees: 28, ignores: 0, erreurs: 0, attente: 0 });
    for (const f of FICHES) {
      const img = db.images.find((i) => i.slug === f.slug)!;
      const tr = db.traductions.find((t) => t.imageId === img.id)!;
      expect(tr.metaTitle).toBe(f.fiche.metaTitle);
      expect(tr.isPublished).toBe(true);
      expect([img.width, img.height]).toEqual([f.width, f.height]);
      expect(img.photographerName).toBeNull();
    }
  });

  it("un second passage ne modifie rien", async () => {
    const db = fauxClient();
    await seed.semerFiches(db, FICHES, MUET);
    db.images[0]!.isActive = false;
    db.traductions[0]!.title = "Titre retouché à la main";
    const avant = JSON.stringify([db.images, db.traductions]);
    const bilan = await seed.semerFiches(db, FICHES, MUET);
    expect(bilan).toEqual({ crees: 0, ignores: 28, erreurs: 0, attente: 0 });
    expect(JSON.stringify([db.images, db.traductions])).toBe(avant);
  });
});
