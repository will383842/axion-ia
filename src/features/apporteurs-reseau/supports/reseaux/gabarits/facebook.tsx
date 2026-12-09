/**
 * Gabarits Facebook (plan § 4.2, § 6.4) au langage de la page collaborateur v4 : fond teinté de la famille, arche
 * et soleil aux deux couleurs, étiquette or / anis, prénom en grand, secteurs en pastilles, accroche. Aucun logo
 * sur la bannière (la photo de profil le porte déjà, charte § 13.5) ; « Axion-IA.com » est écrit dans l'étiquette.
 * Tout texte vit dans la zone utile (zones.ts), à l'écart de la photo de profil (bas gauche), visible sur
 * téléphone ET ordinateur.
 */
import {
  Accroche,
  Arche,
  Disque,
  Etiquette,
  Feutre,
  Prenom,
  Racine,
  Secteurs,
  Soleil,
  famille,
} from "../rendu/briques";
import type { ContexteGabarit, Gabarit, RegistreGabarits } from "../rendu/contexte";

interface Tailles {
  etiquette: number;
  prenom: number;
  accroche: number;
  secteurs: number;
}

function bloc(ctx: ContexteGabarit, t: Tailles) {
  const largeur = ctx.spec.zoneUtile.l;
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
      {Etiquette(ctx, t.etiquette, largeur)}
      {Prenom(ctx, "famille", largeur, t.prenom)}
      {Accroche(ctx, "famille", t.accroche)}
      {Secteurs(ctx, t.secteurs, largeur)}
    </div>
  );
}

const facebookOrdinateur: Gabarit = (ctx) => {
  const f = famille(ctx);
  const decor = (
    <>
      {Soleil(ctx, 1230, -230, 760)}
      {Arche(1330, 150, 250, 480, f.base)}
      {Arche(1366, 190, 178, 440, f.paleSecond)}
      {Disque(1290, 440, 64, f.second)}
      {Disque(1336, 70, 34, f.base)}
      {Disque(1262, 330, 24, f.claire)}
      {Disque(380, 30, 28, f.second)}
      {Feutre(ctx, 440, 520, 380)}
    </>
  );
  return Racine(
    ctx,
    "famille",
    decor,
    bloc(ctx, { etiquette: 40, prenom: 150, accroche: 56, secteurs: 36 }),
  );
};

const facebookTelephone: Gabarit = (ctx) => {
  const f = famille(ctx);
  const decor = (
    <>
      {Soleil(ctx, 1060, -120, 700)}
      {Arche(1190, 440, 260, 484, f.base)}
      {Arche(1226, 480, 188, 444, f.paleSecond)}
      {Disque(1120, 120, 70, f.second)}
      {Disque(1170, 330, 30, f.base)}
      {Disque(960, 700, 40, f.claire)}
      {Disque(300, 150, 30, f.second)}
      {Disque(560, 780, 56, f.second)}
      {Disque(740, 840, 34, f.base)}
      {Disque(880, 740, 26, f.claire)}
    </>
  );
  return Racine(
    ctx,
    "famille",
    decor,
    bloc(ctx, { etiquette: 38, prenom: 120, accroche: 48, secteurs: 34 }),
  );
};

export const GABARITS_FACEBOOK: RegistreGabarits = {
  "facebook-ordinateur": facebookOrdinateur,
  "facebook-telephone": facebookTelephone,
};
