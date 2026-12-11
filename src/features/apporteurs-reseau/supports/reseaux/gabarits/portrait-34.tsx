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

/** Instagram : publication à épingler 1080 × 1440 (SPEC § 4.4). Tout dans la zone sûre `x 80–1000, y 96–1344`. */
async function publication(ctx: ContexteGabarit) {
  const F = familleDe(ctx);
  const avecMetier = Boolean(ctx.p.metier);
  return Racine(ctx, [
    FondHeros(1080, 1440, F, { pas: 10 }),
    RubanSocle(ctx, -80, 1368, 1240, 62, 2.2, 28, 90),
    Arche(ctx, 290, 150, 500, 660, 1.4),
    CarteDep(ctx, 84, 556, 236, 270, 1.3, -5),
    avecMetier ? CarteMetier(ctx, 774, 610, 222, 200, 1.3, 4) : null,
    avecMetier ? await Cachet(ctx, 784, 214, 196, -12) : await Cachet(ctx, 870, 690, 230, -12),
    Logo(ctx, 84, 92, 230),
    Prenom(ctx, 84, 852, 196, 900),
    Etiquette(ctx, 80, 1076, 48, 900),
    Accroche(ctx, 86, 1176, 760, 38),
    RubanSecteurs(ctx, -80, 1280, 1240, 68, -2.8, 30, 40),
  ]);
}

export const GABARITS_PORTRAIT_34: RegistreGabarits = { "instagram-publication": publication };
