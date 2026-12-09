/* eslint-disable @next/next/no-img-element -- images satori (SVG), pas du HTML */
/**
 * Instagram : publication de présentation 1080 × 1440, grille 3:4 sans rognage (plan § 4.4, § 6.4).
 * Fond ivoire, photo en arche (920 × 600 au centre), logo en haut ; tout texte dans la zone utile.
 */
import {
  Accroche,
  LienCourt,
  Lieu,
  Marque,
  Mention,
  Prenom,
  Racine,
  ajusterTaille,
} from "../rendu/briques";
import type { ContexteGabarit, RegistreGabarits } from "../rendu/contexte";

const HAUTEUR_PHOTO = 600;

function publicationInstagram(ctx: ContexteGabarit) {
  const z = ctx.spec.zoneUtile;
  const decor = ctx.photo ? (
    <img
      alt=""
      src={ctx.photo}
      width={z.l}
      height={HAUTEUR_PHOTO}
      style={{
        position: "absolute",
        left: z.x,
        top: z.y + 72 + 40,
        objectFit: "cover",
        borderRadius: `${z.l / 2}px ${z.l / 2}px 32px 32px`,
      }}
    />
  ) : null;
  const tailleLien = ajusterTaille(ctx.p.urlCourte, z.l - 48, 40, 28, "manrope-700");
  const utile = (
    <>
      <div style={{ display: "flex" }}>{Marque(ctx, "clair", "logo", 72)}</div>
      <div style={{ display: "flex", height: HAUTEUR_PHOTO, marginTop: 40 }} />
      <div style={{ display: "flex", flexDirection: "column", marginTop: 40 }}>
        {Prenom(ctx, "clair", z.l, 104)}
        <div style={{ display: "flex", marginTop: 12 }}>{Mention(ctx, "clair", 48)}</div>
        <div style={{ display: "flex", marginTop: 16 }}>{Accroche(ctx, "clair", 56)}</div>
        <div style={{ display: "flex", marginTop: 16 }}>{Lieu(ctx, "clair", 40)}</div>
        <div style={{ display: "flex", marginTop: 20 }}>{LienCourt(ctx, tailleLien)}</div>
      </div>
    </>
  );
  return Racine(ctx, "clair", decor, utile);
}

export const GABARITS_PORTRAIT_34: RegistreGabarits = {
  "instagram-publication": publicationInstagram,
};
