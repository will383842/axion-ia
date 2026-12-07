/**
 * Lecture de la photo publique d'une fiche pour le regard visuel de l'examen (RED-4j) : la variante portrait
 * `p640` en WebP, sans le logo, et rien d'autre. Aucun chemin ne vient de l'utilisateur : le nom du fichier est
 * dérivé du jeton aléatoire de la fiche, et il est vérifié (32 caractères hexadécimaux) avant tout accès au disque.
 *
 * Le worker ne peut pas importer `photo-collaborateur.ts` ni `reviews/photo-storage.ts` (`server-only`) : la
 * résolution des dossiers est donc recopiée ici, à l'identique (volume des médias d'avis, sous-dossier `equipe`).
 * Un test fige les deux formes de chemin.
 */
import { readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

import type { prisma } from "@/lib/prisma";
import { JETON_PHOTO, jetonDeUrl, nomDisque } from "@/server/equipe/photo-variantes";

export interface ImagePourModele {
  mediaType: "image/webp";
  base64: string;
}

/** Même règle que `getReviewMediaBasePath()` puis `racinePublique()`. */
export function dossierPhotosPubliques(env: NodeJS.ProcessEnv = process.env): string {
  const base =
    env["NODE_ENV"] === "production"
      ? (env["REVIEW_MEDIA_PATH"] ?? "/var/data/reviews-media")
      : join(process.cwd(), ".reviews-media");
  return resolve(env["TEAM_PHOTO_PUBLIC_PATH"] ?? join(base, "equipe"));
}

/** Plus de 4 Mo : ce n'est pas une variante de 640 px, on ne l'envoie pas. */
const OCTETS_MAX = 4 * 1024 * 1024;

/** `null` : pas de photo, jeton illisible, fichier absent ou trop gros. Ne lève jamais. */
export async function lirePhotoP640(
  memberId: string,
  db: Pick<typeof prisma, "teamMember">,
  dossier: string = dossierPhotosPubliques(),
): Promise<ImagePourModele | null> {
  try {
    const m = await db.teamMember.findUnique({
      where: { id: memberId },
      select: { photoUrl1024: true },
    });
    const jeton = jetonDeUrl(m?.photoUrl1024 ?? null);
    if (!jeton || !JETON_PHOTO.test(jeton)) return null;
    const octets = await readFile(join(dossier, nomDisque(jeton, 640, "webp", false)));
    if (octets.length === 0 || octets.length > OCTETS_MAX) return null;
    return { mediaType: "image/webp", base64: octets.toString("base64") };
  } catch {
    return null;
  }
}
