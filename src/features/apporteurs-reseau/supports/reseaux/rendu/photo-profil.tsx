/**
 * Gabarit « photo de profil » (plan § 4.1, § 6.4), commun aux réseaux. SOCLE : version de départ complète et
 * conforme, que DEV 3 affine (c'est son fichier).
 *
 * Photo ronde dans un DOUBLE anneau aux deux couleurs de la famille (prune + or, vert + anis) : 24 px de couleur
 * de base (rayon 516 → 540), 16 px de seconde couleur (500 → 516) ; segment bas du cercle (y ≥ 780) en mocha,
 * liseré de la seconde couleur ; logo couleur (largeur 400, bas à y 960) ou « Axion-IA.com » 76 px.
 */
import { Marque, Photo, ZoneUtile, famille } from "./briques";
import type { ContexteGabarit, RegistreGabarits } from "./contexte";

const COTE = 1080;

function profil(genre: "logo" | "texte") {
  return function gabaritPhotoProfil(ctx: ContexteGabarit) {
    const f = famille(ctx);
    // DOUBLE anneau aux deux couleurs de la famille : base à l'extérieur (24 px), seconde à l'intérieur (16 px).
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
          background: f.base,
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 24,
            top: 24,
            width: COTE - 48,
            height: COTE - 48,
            borderRadius: 9999,
            background: f.second,
          }}
        />
        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 40,
            top: 40,
            width: COTE - 80,
            height: COTE - 80,
            borderRadius: 9999,
            overflow: "hidden",
            background: ctx.jetons["fond-fort"],
          }}
        >
          {Photo(ctx, { x: 0, y: 0, l: COTE - 80, h: COTE - 80 })}
          <div
            style={{
              display: "flex",
              position: "absolute",
              left: 0,
              top: 780 - 40,
              width: COTE,
              height: COTE,
              background: ctx.jetons["fond-fort"],
            }}
          />
          <div
            style={{
              display: "flex",
              position: "absolute",
              left: 0,
              top: 780 - 40,
              width: COTE,
              height: 8,
              background: f.second,
            }}
          />
        </div>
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
