/**
 * @vitest-environment node
 */
// RED-4j : lecture de la variante p640 pour le regard visuel. Aucun chemin ne vient de l'utilisateur.
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { dossierPhotosPubliques, lirePhotoP640 } from "../photo-vision";
import { nomDisque } from "@/server/equipe/photo-variantes";

const JETON = "0123456789abcdef0123456789abcdef";
let dir = "";
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "photo-vision-"));
});
afterEach(async () => {
  await rm(dir, { recursive: true, force: true });
});

const db = (url: string | null) =>
  ({ teamMember: { findUnique: async () => ({ photoUrl1024: url }) } }) as never;

describe("dossierPhotosPubliques", () => {
  it("même résolution que la route de la photo : volume des médias d'avis, sous-dossier equipe", () => {
    expect(dossierPhotosPubliques({ NODE_ENV: "production" } as never)).toBe(
      "/var/data/reviews-media/equipe",
    );
    expect(
      dossierPhotosPubliques({ NODE_ENV: "production", REVIEW_MEDIA_PATH: "/m" } as never),
    ).toBe("/m/equipe");
    expect(dossierPhotosPubliques({ TEAM_PHOTO_PUBLIC_PATH: "/p" } as never)).toBe("/p");
    expect(dossierPhotosPubliques({ NODE_ENV: "development" } as never)).toBe(
      join(process.cwd(), ".reviews-media", "equipe"),
    );
  });
});

describe("lirePhotoP640", () => {
  it("lit la variante p640 en WebP, sans logo", async () => {
    await writeFile(join(dir, nomDisque(JETON, 640, "webp", false)), Buffer.from("ABC"));
    await writeFile(join(dir, nomDisque(JETON, 640, "webp", true)), Buffer.from("AVEC-LOGO"));
    const r = await lirePhotoP640("m1", db(`/api/equipe/photo/${JETON}/1024`), dir);
    expect(r).toEqual({ mediaType: "image/webp", base64: Buffer.from("ABC").toString("base64") });
  });
  it("pas de photo, jeton illisible, fichier absent ou vide ⇒ null", async () => {
    expect(await lirePhotoP640("m1", db(null), dir)).toBeNull();
    expect(await lirePhotoP640("m1", db("/../../etc/passwd"), dir)).toBeNull();
    expect(await lirePhotoP640("m1", db(`/api/equipe/photo/${JETON}/1024`), dir)).toBeNull();
    await writeFile(join(dir, nomDisque(JETON, 640, "webp", false)), Buffer.alloc(0));
    expect(await lirePhotoP640("m1", db(`/api/equipe/photo/${JETON}/1024`), dir)).toBeNull();
  });
  it("une erreur de base ne lève jamais", async () => {
    const casse = {
      teamMember: {
        findUnique: async () => {
          throw new Error("boom");
        },
      },
    } as never;
    expect(await lirePhotoP640("m1", casse, dir)).toBeNull();
  });
});
