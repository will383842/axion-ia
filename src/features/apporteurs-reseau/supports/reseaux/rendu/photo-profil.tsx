/**
 * Gabarit « photo de profil » (plan § 4.1, § 6.4), commun aux réseaux. SOCLE : version de départ complète et
 * conforme, que DEV 3 affine (c'est son fichier).
 *
 * Photo plein cadre ; anneau `anneau` de 28 px sur le cercle de rayon 512 → 540 ; segment bas du cercle (y ≥ 800)
 * en mocha ; logo couleur (largeur 400, bas à y 960) ou « Axion-IA.com » 76 px.
 */
import { Marque, Photo, ZoneUtile } from "./briques";
import type { ContexteGabarit, RegistreGabarits } from "./contexte";

const COTE = 1080;

function profil(genre: "logo" | "texte") {
  return function gabaritPhotoProfil(ctx: ContexteGabarit) {
    const decor = (
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: 0,
          width: COTE,
          height: COTE,
          borderRadius: 9999,
          overflow: "hidden",
          background: ctx.jetons["fond-fort"],
        }}
      >
        {Photo(ctx, { x: 0, y: 0, l: COTE, h: COTE })}
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 0,
            top: 800,
            width: COTE,
            height: COTE - 800,
            background: ctx.jetons["fond-fort"],
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 0,
            top: 0,
            width: COTE,
            height: COTE,
            borderRadius: 9999,
            border: `28px solid ${ctx.jetons.anneau}`,
          }}
        />
      </div>
    );
    const hauteurLogo = Math.round(400 / (1229 / 521));
    const pied =
      genre === "logo" ? (
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 0,
            top: 960 - 40 - hauteurLogo,
            width: 1000,
            justifyContent: "center",
          }}
        >
          {Marque(ctx, "fort", "logo", hauteurLogo)}
        </div>
      ) : (
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 0,
            top: 960 - 40 - 76,
            width: 1000,
            justifyContent: "center",
          }}
        >
          {Marque(ctx, "fort", "texte", 76)}
        </div>
      );
    return (
      <div
        style={{
          display: "flex",
          position: "relative",
          width: COTE,
          height: COTE,
          background: ctx.controle ? "#ffffff" : "transparent",
          fontFamily: "Manrope",
        }}
      >
        {ctx.controle ? null : decor}
        {ZoneUtile(ctx.spec.zoneUtile, pied)}
      </div>
    );
  };
}

export const GABARITS_PHOTO_PROFIL: RegistreGabarits = {
  "photo-profil-logo": profil("logo"),
  "photo-profil-texte": profil("texte"),
};
