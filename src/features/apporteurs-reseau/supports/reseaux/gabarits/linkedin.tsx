import {
  CarteDep,
  CarteMetier,
  Cachet,
  Etiquette,
  FondHeros,
  Logo,
  Prenom,
  Racine,
  RubanOffre,
  familleDe,
  rgbaCss,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/**
 * Bannière LinkedIn 1584 × 396 (SPEC § 4.2) : UNE composition pour ordinateur et téléphone. Zone sûre commune
 * `x 244–1340, y 14–180` et `x 560–1340, y 180–300` ; la colonne `x > 1356` (cartes) n'est vue que sur ordinateur.
 */
async function banniere(ctx: ContexteGabarit) {
  const F = familleDe(ctx);
  const avecMetier = Boolean(ctx.p.metier);
  return Racine(ctx, [
    FondHeros(1584, 396, F, {
      lueurs: [
        { cx: 0.92, cy: 0.1, rx: 0.34, ry: 1.1, c: rgbaCss(F.hC) },
        { cx: 0.02, cy: 1.1, rx: 0.42, ry: 1.5, c: rgbaCss(F.hA), stop: 0.74 },
        { cx: 0.2, cy: 0.0, rx: 0.3, ry: 0.9, c: rgbaCss(F.hA2) },
        { cx: 0.58, cy: -0.2, rx: 0.3, ry: 0.9, c: rgbaCss(F.hB) },
      ],
    }),
    avecMetier
      ? CarteDep(ctx, 1384, 20, 180, 172, 0.85, 3)
      : CarteDep(ctx, 1380, 34, 188, 250, 0.95, 3),
    avecMetier ? CarteMetier(ctx, 1388, 204, 176, 112, 0.85, -3) : null,
    RubanOffre(ctx, -60, 322, 1720, 54, 2.2, 24, 40),
    Prenom(ctx, 300, 22, 140, 820),
    Etiquette(ctx, 566, 186, 32, 760),
    await Cachet(ctx, 1238, 200, 120, -12),
    Logo(ctx, 1130, 26, 206),
  ]);
}

export const GABARITS_RESEAU_PRO: RegistreGabarits = { "linkedin-banniere": banniere };
