import {
  Arche,
  Etiquette,
  FondHeros,
  Logo,
  Prenom,
  Racine,
  familleDe,
  rgbaCss,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";
import { ZONE_LINKEDIN_BAS as B, ZONE_LINKEDIN_HAUT as H } from "../zones";

/**
 * Bannière LinkedIn 1584 × 396 : UNE composition pour ordinateur et téléphone, ÉPURÉE. Rien dans les 28 % de gauche
 * (photo de profil sur ordinateur), marge de 8 % en haut et en bas, tout dans `ZONE_LINKEDIN` (x 460–1356 : la
 * partie que le téléphone conserve aussi). Ni bandeau, ni carte, ni cachet.
 */
async function banniere(ctx: ContexteGabarit) {
  const F = familleDe(ctx);
  return Racine(ctx, [
    FondHeros(1584, 396, F, {
      lueurs: [
        { cx: 0.92, cy: 0.1, rx: 0.34, ry: 1.1, c: rgbaCss(F.hC) },
        { cx: 0.02, cy: 1.1, rx: 0.42, ry: 1.5, c: rgbaCss(F.hA), stop: 0.74 },
        { cx: 0.58, cy: -0.2, rx: 0.3, ry: 0.9, c: rgbaCss(F.hB) },
      ],
    }),
    Arche(ctx, H.x, H.y, 120, H.h, 0.5),
    Prenom(ctx, H.x + 150, H.y + 4, 104, 480),
    Logo(ctx, H.x + H.l - 200, H.y + 18, 200),
    Etiquette(ctx, B.x + 10, B.y + 2, 56, B.l, { deuxLignes: true }),
  ]);
}

export const GABARITS_RESEAU_PRO: RegistreGabarits = { "linkedin-banniere": banniere };
