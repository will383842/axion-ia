import {
  Accroche,
  Arche,
  CarteDep,
  CarteMetier,
  Cachet,
  Etiquette,
  FondHeros,
  Logo,
  Prenom,
  Racine,
  RubanSecteurs,
  RubanSocle,
  familleDe,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/**
 * Couverture Facebook 1640 × 924 (SPEC § 4.3) : UN fichier pour les deux appareils. Tout l'essentiel dans la bande
 * `y 150–774` vue sur ordinateur, à droite des photos de profil ; les bandes hautes et basses ne sont que du décor.
 */
async function couverture(ctx: ContexteGabarit) {
  const F = familleDe(ctx);
  const avecMetier = Boolean(ctx.p.metier);
  return Racine(ctx, [
    FondHeros(1640, 924, F),
    RubanSocle(ctx, -60, 766, 1760, 58, 1.6, 26, 60),
    Arche(ctx, 1140, 190, 270, 380, 1),
    avecMetier
      ? CarteDep(ctx, 1430, 268, 186, 196, 1, 3)
      : CarteDep(ctx, 1426, 300, 190, 262, 1, 3),
    avecMetier ? CarteMetier(ctx, 1432, 478, 184, 122, 1, -2) : null,
    Logo(ctx, 1428, 172, 188),
    Prenom(ctx, 520, 204, 148, 610),
    Etiquette(ctx, 516, 384, 34, 620),
    Accroche(ctx, 522, 470, 540, 34),
    await Cachet(ctx, 1150, 560, 120, -12),
    RubanSecteurs(ctx, -60, 646, 1760, 66, -2.4, 30, 160),
  ]);
}

export const GABARITS_FACEBOOK: RegistreGabarits = { "facebook-couverture": couverture };
