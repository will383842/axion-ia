import { MOCHA, TOUCHES } from "../charte";
import { Cadre, Pastille, TamponLieu, flex } from "../socle";

import {
  Colonne,
  altStandard,
  estSombre,
  photosDeVisuel,
  visuelDe,
  texteSur,
  type Gabarit,
} from "./commun";

const majuscule = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);

export const evenement: Gabarit<"evenement"> = {
  fond: () => "mocha",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e } = geo;
    const touche = "safran" as const;
    const t = TOUCHES[touche];
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="mocha"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column" })}>
            <div style={flex({ alignItems: "center", marginBottom: Math.round(20 * e) })}>
              {d.mois ? (
                <Pastille
                  texte={majuscule(d.mois)}
                  fond={t.aplat}
                  couleur={texteSur(t.aplat)}
                  taille={Math.round(24 * e)}
                  angle={-2}
                />
              ) : null}
              <div style={flex({ marginLeft: d.mois ? Math.round(18 * e) : 0 })}>
                <TamponLieu
                  texte={d.lieu}
                  couleur={t.surSombre}
                  fond={MOCHA}
                  taille={Math.round(20 * e)}
                  angle={-3}
                />
              </div>
            </div>
            <Colonne
              geo={geo}
              fond="mocha"
              touche={touche}
              titre={d.titre}
              accent={d.accent}
              sousTitre={d.sousTitre}
              reserveHaut={Math.round(70 * e)}
            />
          </div>
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("mocha"),
          graine: `evenement|${d.titre}`,
          motifParDefaut: "soleil",
        })}
      />
    );
  },
  alt: (d) =>
    altStandard(
      `Axion-IA.com, ${d.mois ? `${d.mois}, ` : ""}${d.lieu} : ${d.titre}`,
      d.visuel,
      "Soleil et formes safran aux couleurs de la charte",
    ),
};
