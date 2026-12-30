/** Les boutons et liens des écrans « Ma page web » au style B : pilules de 52 px, texte de 18 px. */
const PILULE =
  "inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-full px-6 text-center text-[18px] font-bold focus-visible:outline-3 focus-visible:outline-offset-3 focus-visible:outline-solid sm:w-auto sm:self-start";

export const BOUTON_BRIQUE = `${PILULE} bg-terracotta hover:bg-terracotta-deep focus-visible:outline-terracotta text-white`;
export const BOUTON_SAFRAN = `${PILULE} text-ink bg-[var(--color-pep-safran)] hover:bg-[var(--color-pep-jaune-clair)]`;
export const BOUTON_CLAIR = `${PILULE} bg-paper text-terracotta-deep border-terracotta hover:bg-terracotta-soft focus-visible:outline-terracotta border-2`;
/** Sur un bloc sombre ou coloré : contour de la couleur du texte du bloc. */
export const BOUTON_CONTOUR = `${PILULE} border-2 border-current hover:underline`;
export const LIEN =
  "text-terracotta-deep focus-visible:outline-terracotta inline-flex min-h-[48px] items-center text-[18px] font-bold underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid";
