/**
 * Gabarits Facebook (plan § 4.2, § 6.4) : mocha + halo de la palette. Aucun logo sur la bannière (la photo de profil
 * le porte déjà) ; « Axion-IA.com » est écrit dans la mention. Tout texte vit dans la zone utile (zones.ts), à
 * l'écart de la photo de profil (bas gauche) et visible sur téléphone ET ordinateur.
 */
import {
  Accroche,
  Halo,
  LienCourt,
  Lieu,
  Mention,
  Prenom,
  Racine,
  ajusterTaille,
} from "../rendu/briques";
import type { ContexteGabarit, Gabarit, RegistreGabarits } from "../rendu/contexte";

/** Le lien ne descend jamais sous 46 (≈ 10,9 px sur téléphone, 390/1640) : base 48 ≈ 11,4 px, plan § 4. */
interface Tailles {
  prenom: number;
  mention: number;
  accroche: number;
  lieu: number;
  lien: number;
}

function bloc(ctx: ContexteGabarit, t: Tailles, avecLieu: boolean) {
  const largeur = ctx.spec.zoneUtile.l;
  const lien = ajusterTaille(
    ctx.p.urlCourte,
    largeur - 2 * Math.round(t.lien * 0.6) - 8,
    t.lien,
    46,
    "manrope-700",
  );
  const accroche = ajusterTaille(
    "L'IA utile aux entreprises",
    largeur - 40,
    t.accroche,
    40,
    "manrope-500",
  );
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        height: "100%",
        gap: 14,
      }}
    >
      {Prenom(ctx, "fort", largeur, t.prenom)}
      {Mention(ctx, "fort", t.mention)}
      {Accroche(ctx, "fort", accroche)}
      {avecLieu ? Lieu(ctx, "fort", t.lieu) : null}
      {LienCourt(ctx, lien)}
    </div>
  );
}

const facebookOrdinateur: Gabarit = (ctx) =>
  Racine(
    ctx,
    "fort",
    Halo(ctx, 1180, -140, 760),
    bloc(ctx, { prenom: 112, mention: 52, accroche: 56, lieu: 40, lien: 48 }, true),
  );

const facebookTelephone: Gabarit = (ctx) =>
  Racine(
    ctx,
    "fort",
    Halo(ctx, 620, -260, 900),
    bloc(ctx, { prenom: 112, mention: 52, accroche: 52, lieu: 36, lien: 48 }, false),
  );

export const GABARITS_FACEBOOK: RegistreGabarits = {
  "facebook-ordinateur": facebookOrdinateur,
  "facebook-telephone": facebookTelephone,
};
