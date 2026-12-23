/**
 * Lecture des posts d'une page de collaborateur pour la console (G7). Lecture seule :
 * aucune écriture, aucun appel au Studio. Tolérante : table absente ou base de build => vide / 0.
 */
import { prisma } from "@/lib/prisma";

export interface LignePost {
  readonly id: string;
  readonly reseau: string;
  readonly etat: string;
  readonly prevuLe: Date | null;
  readonly publieLe: Date | null;
  readonly lienPublic: string | null;
  readonly retireAMainLe: Date | null;
}

const ORDRE_RESEAU = ["linkedin", "instagram", "facebook"];

function stub(): boolean {
  return Boolean(process.env["DATABASE_URL"]?.includes("stub.invalid"));
}

export async function lirePostsDeLaFiche(memberId: string): Promise<LignePost[]> {
  if (stub()) return [];
  try {
    const lignes = await prisma.teamPagePost.findMany({
      where: { memberId },
      orderBy: { majLe: "asc" },
      take: 50,
      select: {
        id: true,
        reseau: true,
        etat: true,
        prevuLe: true,
        publieLe: true,
        lienPublic: true,
        retireAMainLe: true,
      },
    });
    return [...lignes].sort(
      (a, b) => ORDRE_RESEAU.indexOf(a.reseau) - ORDRE_RESEAU.indexOf(b.reseau),
    );
  } catch {
    return [];
  }
}

/** Posts parus, pas encore retirés à la main, dont la page n'est plus en ligne (compte global). */
export async function compterPostsARetirer(): Promise<number> {
  if (stub()) return 0;
  try {
    return await prisma.teamPagePost.count({
      where: { etat: "publie", retireAMainLe: null, member: { status: { not: "publie" } } },
    });
  } catch {
    return 0;
  }
}
