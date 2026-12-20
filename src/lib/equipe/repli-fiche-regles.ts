/**
 * Règles pures du renvoi d'une fiche de collaborateur vers le formulaire d'Axion-IA.com.
 * Aucun accès à la base ni à `next/*` : importable partout, testable seul.
 *
 * Jamais de 404 sous `/fr/equipe/<slug>` : un client est renvoyé côté serveur vers le formulaire.
 * 308 seulement quand la fin est certaine ; 307 dans tous les autres cas (la page peut revenir).
 */
export const DEPUIS_REPLI = "relais-equipe";
export const ANCRE_FORMULAIRE = "formulaire";
export const CIBLE_REPLI = `/fr/contact?depuis=${DEPUIS_REPLI}#${ANCRE_FORMULAIRE}`;
export const LIGNE_REPLI = "Votre message arrive directement chez Axion-IA.com, qui vous répond.";

export type NatureRepli = "definitif" | "temporaire";

/** Tableau, pas Set : seule la lecture est possible. */
export const RETRAITS_DEFINITIFS: readonly string[] = ["fin_contrat", "demission", "purge"];

export function natureRepli(e: {
  ligne: { status: string; withdrawnBy: string | null; erasureRequestedAt: Date | null } | null;
  empreinte: boolean;
}): NatureRepli {
  const { ligne } = e;
  if (ligne) {
    if (ligne.erasureRequestedAt) return "definitif";
    if (
      ligne.status === "retire" &&
      ligne.withdrawnBy !== null &&
      RETRAITS_DEFINITIFS.includes(ligne.withdrawnBy)
    )
      return "definitif";
    return "temporaire";
  }
  return e.empreinte ? "definitif" : "temporaire";
}

/** Renvoi d'un formulaire de page encore active (interrupteur de la sous-page éteint). */
export function cibleContactActif(slug: string): string {
  return `/fr/contact?depuis=equipe-${slug}#${ANCRE_FORMULAIRE}`;
}

const FORME_SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
export const SLUG_MAX = 120;

/** Un slug de vraie page : minuscules, chiffres, tirets, 120 caractères au plus. */
export function slugBienForme(slug: string): boolean {
  return slug.length > 0 && slug.length <= SLUG_MAX && FORME_SLUG.test(slug);
}
