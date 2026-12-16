import { Arche, Etiquette, FondHeros, Logo, Prenom, Racine, familleDe } from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";
import { ZONE_INSTAGRAM } from "../zones";

/**
 * Instagram : publication à épingler 1080 × 1440, ÉPURÉE : logo, photo, prénom, étiquette. Tout dans le cadre 4:5
 * central (1080 × 1350, que la grille et l'aperçu recadrent) avec 80 px de marge : `ZONE_INSTAGRAM`.
 */
async function publication(ctx: ContexteGabarit) {
  const z = ZONE_INSTAGRAM;
  return Racine(ctx, [
    FondHeros(1080, 1440, familleDe(ctx), { pas: 10 }),
    Logo(ctx, z.x, z.y, 260),
    Arche(ctx, z.x + (z.l - 420) / 2, z.y + 150, 420, 560, 1.2),
    Prenom(ctx, z.x, z.y + 750, 190, z.l),
    Etiquette(ctx, z.x, z.y + 995, 56, z.l, { deuxLignes: true }),
  ]);
}

export const GABARITS_PORTRAIT_34: RegistreGabarits = { "instagram-publication": publication };
