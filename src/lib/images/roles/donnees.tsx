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

const hoteDe = (source: string): string => {
  try {
    return new URL(source).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};

export const donnees: Gabarit<"donnees"> = {
  fond: () => "encre",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e, texte } = geo;
    const touche = toucheDe(d.rubrique);
    const c = FONDS.encre;
    const accent = couleurAccent(touche, "encre");
    const tTitre = tailleTitre(
      d.titre,
      texte.l,
      texte.h * 0.28,
      Math.round(46 * e),
      Math.round(30 * e),
    );
    const tChiffre = tailleTitre(
      d.chiffre,
      texte.l,
      texte.h * 0.36,
      Math.round(170 * e),
      Math.round(60 * e),
    );
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="encre"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column", width: texte.l })}>
            <TitreAccent
              texte={d.titre}
              accent={d.accent}
              taille={tTitre}
              couleur={c.texte}
              couleurAccent={accent}
              largeur={texte.l}
            />
            <div
              style={flex({
                marginTop: Math.round(10 * e),
                fontWeight: 800,
                fontSize: tChiffre,
                lineHeight: 1,
                letterSpacing: -tChiffre * 0.05,
                color: accent,
              })}
            >
              {d.chiffre}
            </div>
            <div
              style={flex({
                marginTop: Math.round(8 * e),
                width: texte.l,
                fontWeight: 700,
                fontSize: Math.round(30 * e),
                lineHeight: 1.2,
                color: c.texte,
              })}
            >
              {d.legende}
            </div>
            <div
              style={flex({
                marginTop: Math.round(12 * e),
                fontWeight: 700,
                fontSize: Math.round(22 * e),
                color: c.doux,
              })}
            >{`Source : ${hoteDe(d.source)}`}</div>
          </div>
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("encre"),
          graine: `donnees|${d.titre}`,
          motifParDefaut: "galets",
        })}
      />
    );
  },
  alt: (d) =>
    `${d.titre} : ${d.chiffre}, ${d.legende}. Source : ${hoteDe(d.source)}. ${NOM_MARQUE}.`,
};
