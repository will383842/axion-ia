/**
 * Instagram : publication de présentation 1080 × 1440, grille 3:4 sans rognage (plan § 4.4, § 6.4). Fond crème de
 * la famille, soleil, photo en arche dans un double liseré aux deux couleurs, étiquette or / anis, prénom en grand,
 * secteurs en pastilles, accroche, logo officiel en haut ; tout texte dans la zone utile.
 */
import {
  Accroche,
  Disque,
  Etiquette,
  LienCourt,
  Marque,
  PhotoArche,
  Prenom,
  Racine,
  Secteurs,
  Soleil,
  ajusterTaille,
  famille,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

const HAUTEUR_PHOTO = 580;

function publicationInstagram(ctx: ContexteGabarit) {
  const f = famille(ctx);
  const z = ctx.spec.zoneUtile;
  const yPhoto = z.y + 72 + 36;
  const decor = (
    <>
      {Soleil(ctx, 640, -200, 640)}
      {Soleil(ctx, -240, 1250, 480)}
      {Disque(960, 330, 44, f.second)}
      {Disque(30, 420, 34, f.base)}
      {Disque(990, 640, 26, f.claire)}
      {Disque(60, 700, 52, f.second)}
      {PhotoArche(ctx, z.x, yPhoto, z.l, HAUTEUR_PHOTO)}
    </>
  );
  const tailleLien = ajusterTaille(ctx.p.urlCourte, z.l - 48, 36, 28, "manrope-700");
  const yTexte = 72 + 36 + HAUTEUR_PHOTO + 34;
  const utile = (
    <>
      <div style={{ display: "flex", position: "absolute", left: 0, top: 0 }}>
        {Marque(ctx, "famille", "logo", 72)}
      </div>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "absolute",
          left: 0,
          top: yTexte,
          width: z.l,
        }}
      >
        {Etiquette(ctx, 36, z.l)}
        <div style={{ display: "flex", marginTop: 14 }}>{Prenom(ctx, "famille", z.l, 120, 80)}</div>
        <div style={{ display: "flex", marginTop: 26 }}>{Accroche(ctx, "famille", 52)}</div>
        <div style={{ display: "flex", marginTop: 18 }}>{Secteurs(ctx, 32, z.l)}</div>
        <div style={{ display: "flex", marginTop: 22 }}>{LienCourt(ctx, tailleLien)}</div>
      </div>
    </>
  );
  return Racine(ctx, "famille", decor, utile);
}

export const GABARITS_PORTRAIT_34: RegistreGabarits = {
  "instagram-publication": publicationInstagram,
};
