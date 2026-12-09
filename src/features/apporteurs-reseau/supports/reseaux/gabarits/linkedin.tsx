/**
 * Gabarits LinkedIn (plan § 4.3, § 6.4, § 8.3) : 1584 × 396. La photo de profil recouvre x 0 → 440, y 170 → 396 :
 * tout le texte et le repère tiennent dans la zone utile de la spécification, à droite de cette photo.
 */
import type { ReactElement } from "react";
import {
  Racine,
  Prenom,
  Mention,
  LienCourt,
  Marque,
  Halo,
  couleurTexte,
  couperAuMot,
} from "../rendu/briques";
import type { ContexteGabarit, Gabarit, RegistreGabarits } from "../rendu/contexte";

/** Intitulé, une ligne, coupé au mot entier (§ 6.3). `null` sans intitulé. */
function Intitule(ctx: ContexteGabarit, largeurMax: number, taille: number): ReactElement | null {
  if (!ctx.p.intitule) return null;
  return (
    <div
      style={{
        display: "flex",
        fontSize: taille,
        fontWeight: 500,
        lineHeight: 1.1,
        color: couleurTexte(ctx, "clair"),
      }}
    >
      {couperAuMot(ctx.p.intitule, largeurMax, taille, "manrope-500")}
    </div>
  );
}

const linkedinOrdinateur: Gabarit = (ctx) => {
  const z = ctx.spec.zoneUtile;
  const accentDoux = ctx.jetons["accent-doux"];
  const decor = (
    <div
      style={{
        display: "flex",
        position: "absolute",
        left: 1330,
        top: 0,
        width: 254,
        height: 396,
        background: accentDoux,
      }}
    />
  );
  return Racine(
    ctx,
    "clair",
    decor,
    <>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          width: z.l,
        }}
      >
        {Prenom(ctx, "clair", 640, 88, 60)}
        {Marque(ctx, "clair", "logo", 64)}
      </div>
      <div style={{ display: "flex", marginTop: 14 }}>{Mention(ctx, "clair", 44)}</div>
      <div style={{ display: "flex", marginTop: 14 }}>{Intitule(ctx, 900, 36)}</div>
      <div style={{ display: "flex", marginTop: 26 }}>{LienCourt(ctx, 34)}</div>
    </>,
  );
};

const linkedinTelephone: Gabarit = (ctx) => {
  const decor = (
    <>
      {Halo(ctx, 1180, -120, 360)}
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 460,
          top: 360,
          width: 880,
          height: 8,
          background: ctx.jetons.accent,
        }}
      />
    </>
  );
  return Racine(
    ctx,
    "clair",
    decor,
    <>
      {Prenom(ctx, "clair", 880, 96, 64)}
      <div style={{ display: "flex", marginTop: 16 }}>{Mention(ctx, "clair", 52)}</div>
      <div style={{ display: "flex", marginTop: 20 }}>{Marque(ctx, "clair", "texte", 44)}</div>
    </>,
  );
};

export const GABARITS_RESEAU_PRO: RegistreGabarits = {
  "linkedin-ordinateur": linkedinOrdinateur,
  "linkedin-telephone": linkedinTelephone,
};
