import {
  AnneauCercle,
  Cachet,
  FiletFamille,
  FondHeros,
  LogoCentre,
  Photo,
  Racine,
  familleDe,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

/**
 * Les trois visuels de la FICHE OFFICIELLE d'Axion-IA.com (GOOGLE-BUSINESS-AUDIT, SPEC § 4.7) : aucune fiche au nom
 * d'un collaborateur. Logo officiel seul dans la case « logo » ; couverture et photo d'équipe = photo réelle plein
 * cadre, non retouchée, AUCUN mot ; filet de famille en pied et cachet sans lettres en bordure.
 */
const photoPleine = (ctx: ContexteGabarit, W: number, H: number, ancrageY: number) =>
  ctx.photo ? Photo(ctx.photo, W, H, ancrageY, { position: "absolute", left: 0, top: 0 }) : null;

function logo(ctx: ContexteGabarit) {
  return Racine(ctx, [
    FondHeros(720, 720, familleDe(ctx)),
    AnneauCercle(familleDe(ctx), 720),
    LogoCentre(ctx, 360, 360, 520),
  ]);
}

async function couverture(ctx: ContexteGabarit) {
  return Racine(ctx, [
    photoPleine(ctx, 1024, 576, 2),
    FiletFamille(familleDe(ctx), 1024, 576, 26),
    await Cachet(ctx, 190, 462, 104, -10, { texte: false }),
  ]);
}

async function photo(ctx: ContexteGabarit) {
  return Racine(ctx, [
    photoPleine(ctx, 1200, 900, 0),
    FiletFamille(familleDe(ctx), 1200, 900, 30),
    await Cachet(ctx, 1078, 766, 140, 10, { texte: false }),
  ]);
}

export const GABARITS_GOOGLE_BUSINESS: RegistreGabarits = {
  "gbp-logo": logo,
  "gbp-couverture": couverture,
  "gbp-photo": photo,
};
