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
  // Fin de phrase : dernier . ! ? dans les `max` premiers signes, suivi d'un espace
  // (la tranche de max + 1 signes ne sert qu'à voir ce qui suit le dernier signe gardé).
  const tranche = propre.slice(0, max + 1);
  let fin = -1;
  for (let i = max - 1; i >= 0; i--) {
    if (/[.!?]/.test(tranche[i] ?? "") && tranche[i + 1] === " ") {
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
