/**
 * Photo de profil 1080 × 1080 (SPEC § 4.1), commune aux réseaux à photo : fond héros, photo ronde à double anneau,
 * logo officiel dans le cercle ; la variante `photo-profil-cachet` ajoute le cachet en haut à droite, hors visage.
 */
import { AnneauxLogo, Cachet, FondHeros, Racine, familleDe } from "./briques";
import type { ContexteGabarit, RegistreGabarits } from "./contexte";

const profil = (avecCachet: boolean) =>
  async function gabaritPhotoProfil(ctx: ContexteGabarit) {
    return Racine(ctx, [
      FondHeros(1080, 1080, familleDe(ctx)),
      AnneauxLogo(ctx, 540, 540, 540),
      ...(avecCachet ? [await Cachet(ctx, 822, 262, 250, -12)] : []),
    ]);
  };

export const GABARITS_PHOTO_PROFIL: RegistreGabarits = {
  "photo-profil": profil(false),
  "photo-profil-cachet": profil(true),
};
