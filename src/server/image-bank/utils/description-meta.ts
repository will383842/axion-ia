// Lot 8 (audit 22/12/2026) : une description méta ne dépasse pas 160 signes à l'affichage.
// La base garde le texte entier ; seule la balise est plafonnée.

export const DESCRIPTION_META_MAX = 160;

/** Coupe à la fin d'une phrase si possible, sinon à un mot entier (sans point de suspension). */
export function plafonnerDescriptionMeta(
  texte: string,
  max: number = DESCRIPTION_META_MAX,
): string {
  const propre = texte.replace(/\s+/g, " ").trim();
  if (propre.length <= max) return propre;
  const tranche = propre.slice(0, max + 1);
  // Fin de phrase : dernier . ! ? suivi d'un espace ou de la fin de la tranche.
  let fin = -1;
  for (let i = tranche.length - 1; i >= 0; i--) {
    if (/[.!?]/.test(tranche[i] ?? "") && (i === tranche.length - 1 || tranche[i + 1] === " ")) {
      fin = i;
      break;
    }
  }
  if (fin >= 60) return tranche.slice(0, fin + 1);
  const espace = tranche.lastIndexOf(" ", max);
  const coupe = (espace > 0 ? tranche.slice(0, espace) : propre.slice(0, max)).replace(
    /[\s,;:–—-]+$/,
    "",
  );
  return coupe;
}
