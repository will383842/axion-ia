import { NOM_MARQUE } from "../charte";
import { Cadre, FONDS, flex, tailleTitre } from "../socle";

import {
  couleurAccent,
  estSombre,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  type Gabarit,
} from "./commun";

export const citation: Gabarit<"citation"> = {
  fond: () => "mocha",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e, texte } = geo;
    const touche = toucheDe(d.rubrique);
    const c = FONDS.mocha;
    const accent = couleurAccent(touche, "mocha");
    const tQ = tailleTitre(
      d.citation,
      texte.l,
      texte.h * 0.5,
      Math.round(58 * e),
      Math.round(32 * e),
    );
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="mocha"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column", width: texte.l })}>
            <div
              style={flex({
                fontFamily: "Fraunces",
                fontStyle: "italic",
                fontWeight: 400,
                fontSize: Math.round(110 * e),
                lineHeight: 0.7,
                color: accent,
                height: Math.round(60 * e),
              })}
            >
              «
            </div>
            <div
              style={flex({
                width: texte.l,
                fontFamily: "Fraunces",
                fontStyle: "italic",
                fontWeight: 400,
                fontSize: tQ,
                lineHeight: 1.12,
                color: c.texte,
              })}
            >
              {d.citation}
            </div>
            <div
              style={flex({
                marginTop: Math.round(22 * e),
                fontWeight: 800,
                fontSize: Math.round(30 * e),
                color: accent,
              })}
            >
              {d.auteur}
            </div>
            {d.fonction ? (
              <div
                style={flex({
                  marginTop: Math.round(6 * e),
                  fontWeight: 700,
                  fontSize: Math.round(24 * e),
                  color: c.doux,
                })}
              >
                {d.fonction}
              </div>
            ) : null}
          </div>
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("mocha"),
          graine: `citation|${d.citation}`,
        })}
      />
    );
  },
  alt: (d) =>
    `Citation de ${d.auteur}, ${NOM_MARQUE}. ${d.visuel?.type === "photo" ? d.visuel.alt : "Illustration aux couleurs de la charte"}.`,
};
