/**
 * Les publications officielles d'Axion-IA.com, lues depuis UNE source (`TeamPagePost`, rempli par le Studio).
 * Lecture seule. Seules les publications parues, non retirées, avec un lien public vers un réseau connu, et dont
 * la page reste en ligne, sont montrées : aucun nom, aucun texte. Jamais d'exception : une panne le dit.
 */
import "server-only";

import { prisma } from "@/lib/prisma";

export type ReseauPublication = "linkedin" | "facebook" | "instagram";

export interface Publication {
  readonly reseau: ReseauPublication;
  readonly publieLe: Date | null;
  readonly lien: string;
}

export type FilPublications =
  | { readonly etat: "ok"; readonly publications: readonly Publication[] }
  | { readonly etat: "indisponible" };

export const NOM_RESEAU: Readonly<Record<ReseauPublication, string>> = {
  linkedin: "LinkedIn",
  facebook: "Facebook",
  instagram: "Instagram",
};

const HOTES: Readonly<Record<ReseauPublication, string>> = {
  linkedin: "linkedin.com",
  facebook: "facebook.com",
  instagram: "instagram.com",
};

/** Un lien public sûr : https, et sur le domaine du réseau annoncé. Sinon `null`. */
export function lienSur(reseau: string, lien: string | null): string | null {
  if (!lien || !Object.hasOwn(HOTES, reseau)) return null;
  try {
    const u = new URL(lien);
    const attendu = HOTES[reseau as ReseauPublication];
    if (u.protocol !== "https:" || u.username || u.password) return null;
    return u.hostname === attendu || u.hostname.endsWith(`.${attendu}`) ? u.href : null;
  } catch {
    return null;
  }
}

/** La fenêtre de partage DU réseau (rien n'est publié à la place de la personne). Instagram n'en a pas. */
export function lienPartage(p: Publication): string | null {
  const u = encodeURIComponent(p.lien);
  if (p.reseau === "facebook") return `https://www.facebook.com/sharer/sharer.php?u=${u}`;
  if (p.reseau === "linkedin") return `https://www.linkedin.com/sharing/share-offsite/?url=${u}`;
  return null;
}

export const PUBLICATIONS_MONTREES = 10;

export async function lirePublications(): Promise<FilPublications> {
  try {
    const lignes = await prisma.teamPagePost.findMany({
      where: {
        etat: "publie",
        retireAMainLe: null,
        lienPublic: { not: null },
        member: { status: "publie", erasureRequestedAt: null },
      },
      orderBy: [{ publieLe: { sort: "desc", nulls: "last" } }, { majLe: "desc" }],
      take: 30,
      select: { reseau: true, publieLe: true, lienPublic: true },
    });
    const publications = lignes
      .flatMap((l) => {
        const lien = lienSur(l.reseau, l.lienPublic);
        return lien ? [{ reseau: l.reseau as ReseauPublication, publieLe: l.publieLe, lien }] : [];
      })
      .slice(0, PUBLICATIONS_MONTREES);
    return { etat: "ok", publications };
  } catch {
    return { etat: "indisponible" };
  }
}
