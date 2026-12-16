import { NOM_MARQUE } from "../charte";
import { Cadre, FONDS, TitreAccent, flex, tailleTitre } from "../socle";

import {
  couleurAccent,
  estSombre,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  type Gabarit,
} from "./commun";

/** Plaquette : « L'IA doit servir l'activité réelle » — le dernier mot, coloré et souligné. */
const dernierMot = (t: string): string =>
  t
    .trim()
    .split(/\s+/)
    .at(-1)
    ?.replace(/[«»"”.!?,;:]+$/u, "") ?? "";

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
                fontFamily: "Manrope",
                fontWeight: 800,
                fontSize: Math.round(110 * e),
                lineHeight: 0.7,
                color: accent,
                height: Math.round(80 * e),
              })}
            >
              «
            </div>
            <TitreAccent
              texte={d.citation}
              accent={d.accent ?? dernierMot(d.citation)}
              taille={tQ}
              couleur={c.texte}
              couleurAccent={accent}
              largeur={texte.l}
              motsMax={18}
            />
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
