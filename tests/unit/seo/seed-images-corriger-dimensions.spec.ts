/* eslint-disable @typescript-eslint/no-explicit-any -- faux client Prisma */
// @vitest-environment node
//
// scripts/image-bank/corriger-dimensions.cjs, exécuté sur une base en mémoire qui applique
// les clauses `where` et annule la transaction en cas d'erreur.

import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";

import { imageVersionFor } from "@/server/image-bank/utils/paths";

const { principal } = createRequire(import.meta.url)(
  join(process.cwd(), "scripts", "image-bank", "corriger-dimensions.cjs"),
) as { principal: (argv: string[], deps: any) => Promise<any> };

const HIER = new Date("2026-05-20T10:00:00.000Z");
const MUET = { log: () => undefined };
let racine: string;
let dossier: string;
let empreinte: string;

const webp = (width: number, height: number) =>
  sharp({ create: { width, height, channels: 3, background: "#b23f16" } })
    .webp()
    .toBuffer();

beforeEach(async () => {
  dossier = mkdtempSync(join(tmpdir(), "corriger-"));
  racine = join(dossier, "public");
  mkdirSync(join(racine, "images"), { recursive: true });
  const octets = await webp(320, 180);
  empreinte = createHash("sha256").update(octets).digest("hex");
  for (const nom of ["a", "b"]) {
    writeFileSync(join(racine, "images", `${nom}.webp`), octets);
    writeFileSync(join(racine, "images", `${nom}.avif`), "x");
    writeFileSync(join(racine, "images", `${nom}-thumb.webp`), "x");
  }
});

const ligne = (slug: string, plus: object = {}) => ({
  id: `id-${slug}`,
  slug,
  filePath: `images/${slug}.webp`,
  thumbnailPath: null,
  avifPath: `images/${slug}.avif`,
  width: 1200,
  height: 1200,
  orientation: "square",
  aspectRatio: "1:1",
  fileSize: 0,
  fileHash: null,
  updatedAt: HIER,
  deletedAt: null,
  isActive: false,
  keywordsPrimary: "intact",
  ...plus,
});

function base(lignes: any[]) {
  const egal = (x: any, y: any) =>
    x instanceof Date && y instanceof Date ? x.getTime() === y.getTime() : x === y;
  const db: any = {
    lignes,
    ecritures: 0,
    imageAsset: {
      findMany: async ({ where }: any) =>
        db.lignes
          .filter(
            (l: any) =>
              l.deletedAt === where.deletedAt &&
              where.OR.some((o: any) => l.filePath.startsWith(o.filePath.startsWith)),
          )
          .map((l: any) => ({ ...l })),
      findUnique: async ({ where }: any) => db.lignes.find((l: any) => l.id === where.id) ?? null,
      updateMany: async ({ where, data }: any) => {
        const visees = db.lignes.filter((l: any) =>
          Object.entries(where).every(([c, v]) => egal(l[c], v)),
        );
        for (const l of visees) Object.assign(l, data);
        db.ecritures += visees.length;
        return { count: visees.length };
      },
    },
    $transaction: async (f: any) => {
      const avant = db.lignes.map((l: any) => ({ ...l }));
      try {
        return await f(db);
      } catch (e) {
        db.lignes = avant;
        throw e;
      }
    },
  };
  return db;
}
const lancer = (db: any, ...argv: string[]) =>
  principal(argv, { prisma: db, journal: MUET, racine });
const sauvegarde = (n = 1) => join(dossier, `avant-${n}.json`);
const JUSTE = {
  width: 320,
  height: 180,
  orientation: "landscape",
  aspectRatio: "16:9",
};

describe("corriger-dimensions", () => {
  it("par défaut : essai à blanc, 0 écriture", async () => {
    const db = base([ligne("a")]);
    expect(await lancer(db)).toMatchObject({ aCorriger: 1, corrigees: 0 });
    expect(db.ecritures).toBe(0);
  });

  it("--appliquer : dimensions, taille, empreinte et vignette du fichier, rien d'autre", async () => {
    const db = base([ligne("a"), ligne("b")]);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    expect(db.lignes[0]).toEqual(
      ligne("a", {
        ...JUSTE,
        fileSize: readFileSync(join(racine, "images/a.webp")).length,
        fileHash: empreinte,
        thumbnailPath: "images/a-thumb.webp",
        // updatedAt, isActive et mots-clés inchangés : `ligne` les porte tels quels.
      }),
    );
    // 2e passage : 0 écriture, pas même un fichier de sauvegarde.
    db.ecritures = 0;
    expect(await lancer(db, "--appliquer", "--sauvegarde", sauvegarde(2))).toMatchObject({
      justes: 2,
      corrigees: 0,
    });
    expect(db.ecritures).toBe(0);
    expect(existsSync(sauvegarde(2))).toBe(false);
  });

  it("un fichier vraiment remplacé change l'empreinte ET la date", async () => {
    const db = base([ligne("a", { fileHash: "0".repeat(64) })]);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    expect(db.lignes[0].fileHash).toBe(empreinte);
    expect(db.lignes[0].updatedAt.getTime()).toBeGreaterThan(HIER.getTime());
  });

  // IMAGES-153 — un fichier réécrit sous la même adresse : le `?v=` doit changer, sinon le cache
  // long garde l'ancien. Vrai avec une empreinte déjà écrite comme sans empreinte.
  it.each([["0".repeat(64)], [null]])(
    "--appliquer change le `?v=` de l'adresse (empreinte d'avant : %s)",
    async (fileHash) => {
      const db = base([ligne("a", { fileHash })]);
      const avant = imageVersionFor(db.lignes[0]);
      await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
      expect(imageVersionFor(db.lignes[0])).toBe(empreinte.slice(0, 12));
      expect(imageVersionFor(db.lignes[0])).not.toBe(avant);
    },
  );

  it("ne touche ni les images de la console, ni les supprimées, ni celles sans fichier", async () => {
    const lignes = [
      ligne("a"),
      ligne("console", { filePath: "/image-bank/x/image-lg.webp" }),
      ligne("b", { deletedAt: HIER }),
      ligne("sans-fichier"),
    ];
    const db = base(lignes.map((l) => ({ ...l })));
    const bilan = await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    expect(bilan).toMatchObject({ lues: 2, absents: 1, corrigees: 1 });
    expect(db.lignes.slice(1)).toEqual(lignes.slice(1));
  });

  it("un fichier illisible refuse tout le passage", async () => {
    writeFileSync(join(racine, "images/b.webp"), "pas une image");
    const db = base([ligne("a"), ligne("b")]);
    await expect(lancer(db, "--appliquer", "--sauvegarde", sauvegarde())).rejects.toThrow(/REFUS/);
    expect(db.ecritures).toBe(0);
  });

  it("une ligne modifiée pendant le passage annule tout", async () => {
    const db = base([ligne("a"), ligne("b")]);
    const lire = db.imageAsset.findMany;
    db.imageAsset.findMany = async (q: any) => {
      const lues = await lire(q);
      db.lignes[1].updatedAt = new Date();
      return lues;
    };
    await expect(lancer(db, "--appliquer", "--sauvegarde", sauvegarde())).rejects.toThrow(
      /entre-temps/,
    );
    expect(db.lignes[0]).toEqual(ligne("a"));
  });

  it("refuse --appliquer sans sauvegarde, d'écraser une sauvegarde, et un argument inconnu", async () => {
    const db = base([ligne("a")]);
    await expect(lancer(db, "--appliquer")).rejects.toThrow(/--sauvegarde/);
    await expect(lancer(db, "--aplique")).rejects.toThrow(/inconnu/);
    writeFileSync(sauvegarde(), "précieuse");
    await expect(lancer(db, "--appliquer", "--sauvegarde", sauvegarde())).rejects.toThrow(/EEXIST/);
    expect(readFileSync(sauvegarde(), "utf8")).toBe("précieuse");
    expect(db.ecritures).toBe(0);
  });

  it("--sauvegarder-seulement n'écrit rien en base ; --retablir rend l'état d'avant", async () => {
    const db = base([ligne("a"), ligne("b")]);
    await lancer(db, "--sauvegarder-seulement", sauvegarde());
    expect(db.ecritures).toBe(0);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde(2));
    db.lignes[1].width = 999; // retouchée depuis : doit être sautée
    db.ecritures = 0;
    await lancer(db, "--retablir", sauvegarde());
    expect(db.ecritures).toBe(0);
    const bilan = await lancer(db, "--retablir", sauvegarde(), "--appliquer");
    expect(bilan).toMatchObject({ retablies: 1, sautees: 1 });
    expect(db.lignes[0]).toEqual(ligne("a"));
    expect(db.lignes[1].width).toBe(999);
  });

  it("--retablir garde la date d'une fiche retouchée depuis, et sa retouche", async () => {
    const db = base([ligne("a"), ligne("b")]);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    const retouche = new Date("2026-12-20T08:00:00.000Z");
    Object.assign(db.lignes[0], { keywordsPrimary: "retouché", updatedAt: retouche });
    expect(await lancer(db, "--retablir", sauvegarde(), "--appliquer")).toMatchObject({
      retablies: 2,
    });
    expect(db.lignes[0]).toEqual(ligne("a", { keywordsPrimary: "retouché", updatedAt: retouche }));
    expect(db.lignes[1]).toEqual(ligne("b"));
  });

  it("--retablir d'une image remplacée : date d'avant si rien n'a bougé, sinon date actuelle", async () => {
    const avant = { fileHash: "0".repeat(64) };
    const db = base([ligne("a", avant), ligne("b", avant)]);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    const retouche = new Date("2030-01-01T00:00:00.000Z");
    db.lignes[1].updatedAt = retouche;
    await lancer(db, "--retablir", sauvegarde(), "--appliquer");
    expect(db.lignes).toEqual([ligne("a", avant), ligne("b", { ...avant, updatedAt: retouche })]);
  });

  it("--retablir : une ligne qui bouge entre la lecture et l'écriture est sautée", async () => {
    const db = base([ligne("a")]);
    await lancer(db, "--appliquer", "--sauvegarde", sauvegarde());
    const retouche = new Date("2030-01-01T00:00:00.000Z");
    const lire = db.imageAsset.findUnique;
    db.imageAsset.findUnique = async (q: any) => {
      const lue = { ...(await lire(q)) };
      db.lignes[0].updatedAt = retouche;
      return lue;
    };
    expect(await lancer(db, "--retablir", sauvegarde(), "--appliquer")).toMatchObject({
      retablies: 0,
      sautees: 1,
    });
    expect(db.lignes[0]).toMatchObject({ ...JUSTE, updatedAt: retouche });
  });

  it("relecture avant validation : une écriture sans effet annule tout", async () => {
    const db = base([ligne("a"), ligne("b")]);
    const ecrire = db.imageAsset.updateMany;
    // La base répond « 1 ligne écrite » mais garde l'ancienne largeur de la 2e image.
    db.imageAsset.updateMany = async (q: any) =>
      ecrire(q.where.id === "id-b" ? { ...q, data: { ...q.data, width: 1200 } } : q);
    await expect(lancer(db, "--appliquer", "--sauvegarde", sauvegarde())).rejects.toThrow(
      /écart restant/,
    );
    expect(db.lignes).toEqual([ligne("a"), ligne("b")]);
  });
});
