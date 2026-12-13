// ⚠️ Atteint par le WORKER (tsx, hors Next) : aucun `server-only`, aucun `next/*`, et rien de ce que ce fichier
// importe n'en porte (`@/lib/indexnow`, `@/lib/prisma`, `@/lib/site-url`).
/**
 * B3 (audit ZA du 09/12/2026) — annoncer un RETRAIT de page aux moteurs.
 *
 * Règle : dès qu'un événement `mise_en_ligne_signalee` existe pour la fiche, son retrait est annoncé, QUELLE QUE
 * SOIT la position de l'interrupteur `equipe.signalement_moteurs` (jamais lu ici). Éteindre l'interrupteur
 * (retour arrière, `pages eteindre`) ne doit pas laisser en ligne, dans les moteurs, une page qui n'existe plus.
 * Une fiche jamais signalée n'a rien à retirer chez eux : aucun envoi.
 *
 * Jamais bloquant : aucune exception ne sort (le retrait ne dépend pas de ce qui se passe ici).
 */
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";

const ACTION_MISE_EN_LIGNE_SIGNALEE = "mise_en_ligne_signalee";

/** Vrai si la mise en ligne de la fiche (par son adresse actuelle) a déjà été signalée aux moteurs. */
export async function ficheAEteSignalee(slug: string): Promise<boolean> {
  try {
    const e = await prisma.teamMemberEvent.findFirst({
      where: { action: ACTION_MISE_EN_LIGNE_SIGNALEE, member: { slug } },
      select: { id: true },
    });
    return e !== null;
  } catch {
    return false;
  }
}

/**
 * Prévient IndexNow et Bing du retrait : la fiche, la liste et les chemins en plus (région, ville).
 * `dejaSignalee` : à fournir quand le journal de la fiche va disparaître (effacement) — l'appelant lit l'état
 * AVANT la suppression avec `ficheAEteSignalee`. Rend `true` si le signalement est lancé.
 */
export async function signalerRetraitAuxMoteurs(
  slug: string,
  extras: ReadonlyArray<string> = [],
  options: { readonly dejaSignalee?: boolean } = {},
): Promise<boolean> {
  try {
    const signalee = options.dejaSignalee ?? (await ficheAEteSignalee(slug));
    if (!signalee) return false;
    // Import à la demande : `@/lib/indexnow` tire les notifications (Telegram…), inutiles tant qu'aucun
    // signalement ne part, et la chaîne d'import du retrait de page reste légère.
    const { pingIndexNow } = await import("@/lib/indexnow");
    pingIndexNow(
      [
        `${SITE_URL}/fr/equipe/${slug}`,
        `${SITE_URL}/fr/equipe`,
        // Plan des images des collaborateurs : la photo retirée en sort.
        `${SITE_URL}/sitemaps/images-equipe.xml`,
        ...extras.map((c) => `${SITE_URL}${c}`),
      ],
      "equipe",
    );
    return true;
  } catch {
    return false;
  }
}
