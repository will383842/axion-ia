/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node

/**
 * Verrou GEO-089 : le semis ne réécrit JAMAIS une image déjà en base.
 *
 * Défaut d'origine (audit du 2026-08-14) : un `upsert` par slug remplaçait à chaque passage
 * les textes enrichis par une dérivation du slug. Il en restait une partie (audit du
 * 2026-12-22) : chaque passage touchait les 133 lignes, donc `updatedAt`, donc les `lastmod`,
 * et remettait `isPublished` à vrai sur une image dépubliée.
 *
 * Le semis est ici EXÉCUTÉ sur une base en mémoire qui compte ses écritures.
 */

import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it, vi } from "vitest";

const CHEMIN = join(process.cwd(), "scripts", "seed-images.cjs");
const SOURCE = readFileSync(CHEMIN, "utf8");
const seed = createRequire(import.meta.url)(CHEMIN) as {
  seed: (db: unknown, portee?: string, o?: { aBlanc?: boolean }) => Promise<void>;
  lireToutesLesFiches: () => unknown[];
};
vi.spyOn(console, "log").mockImplementation(() => undefined);

function base() {
  const images: any[] = [];
  const traductions: any[] = [];
  const ecritures: string[] = [];
  const interdit = (nom: string) => async () => {
    ecritures.push(nom);
    return { id: "x", count: 1 };
  };
  const autres = (t: string) =>
    Object.fromEntries(
      ["upsert", "update", "updateMany", "delete", "deleteMany"].map((m) => [
        m,
        interdit(`${t}.${m}`),
      ]),
    );
  return {
    images,
    traductions,
    ecritures,
    imageAsset: {
      ...autres("image"),
      findUnique: async ({ where }: any) => images.find((i) => i.slug === where.slug) ?? null,
      create: async ({ data }: any) => {
        ecritures.push("image.create");
        const { translations, ...image } = data;
        images.push({ id: `i${images.length}`, deletedAt: null, ...image });
        traductions.push({ imageId: images.at(-1).id, ...translations.create });
      },
    },
    imageAssetTranslation: {
      ...autres("traduction"),
      findUnique: async ({ where }: any) =>
        traductions.find((t) => t.imageId === where.imageId_languageCode.imageId) ?? null,
      create: async ({ data }: any) => {
        ecritures.push("traduction.create");
        traductions.push(data);
      },
    },
  };
}

describe("GEO-089 — portée « toutes » : création seule", () => {
  it("1er passage : crée tout ; 2e passage : 0 écriture et base identique", async () => {
    const db = base();
    await seed.seed(db, "toutes");
    expect(db.images).toHaveLength(133 + seed.lireToutesLesFiches().length);
    expect(new Set(db.ecritures)).toEqual(new Set(["image.create"]));

    db.ecritures.length = 0;
    const avant = JSON.stringify([db.images, db.traductions]);
    await seed.seed(db, "toutes");
    expect(db.ecritures).toEqual([]);
    expect(JSON.stringify([db.images, db.traductions])).toBe(avant);
  });

  it("textes enrichis, image dépubliée, chemins et mots-clés retouchés restent intacts", async () => {
    const db = base();
    await seed.seed(db, "toutes");
    Object.assign(db.images[0], { keywordsPrimary: "retouché", module: "autre", isActive: false });
    Object.assign(db.traductions[0], { title: "Titre enrichi", alt: "Alt", isPublished: false });
    db.ecritures.length = 0;
    await seed.seed(db, "toutes");
    expect(db.ecritures).toEqual([]);
    expect(db.traductions[0]).toMatchObject({ title: "Titre enrichi", isPublished: false });
  });

  it("une traduction FR absente est créée, sauf pour une image désactivée ou supprimée", async () => {
    const db = base();
    await seed.seed(db, "toutes");
    const orphelines = db.images.slice(0, 3);
    orphelines[1].isActive = false;
    orphelines[2].deletedAt = new Date();
    const ids = new Set(orphelines.map((i) => i.id));
    const gardees = db.traductions.filter((t) => !ids.has(t.imageId));
    db.traductions.splice(0, db.traductions.length, ...gardees);
    db.ecritures.length = 0;
    await seed.seed(db, "toutes");
    expect(db.ecritures).toEqual(["traduction.create"]);
    expect(db.traductions.at(-1).imageId).toBe(orphelines[0].id);
  });

  it("aucun upsert ni suppression dans le script ; la raison reste écrite", () => {
    expect(SOURCE).not.toMatch(/\.(upsert|delete|deleteMany)\(/);
    expect(SOURCE).toMatch(/GEO-089/);
  });
});
