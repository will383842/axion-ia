import { IVOIRE, MOCHA, TOUCHES } from "../charte";
import { Arches, Cadre, flex } from "../socle";

import { Colonne, altStandard, toucheDe, type Gabarit } from "./commun";

export const hubEquipe: Gabarit<"hub-equipe"> = {
  fond: () => "ivoire",
  photos: () => [],
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { l, h } = geo.visuel;
    const touche = toucheDe(d.rubrique);
    const t = TOUCHES[touche];
    const m = Math.round(l * 0.08);
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <Colonne
            geo={geo}
            fond="ivoire"
            touche={touche}
            titre={d.titre}
            accent={d.accent}
            sousTitre={d.sousTitre}
          />
        }
        visuel={
          <div
            style={flex({
              width: l,
              height: h,
              background: t.doux,
              alignItems: "flex-end",
              padding: `0 ${m}px`,
            })}
          >
            <Arches
              l={l - 2 * m}
              h={Math.round(h * 0.86)}
              ecart={14}
              arches={[
                { couleur: t.aplat, hauteur: 0.66, silhouette: IVOIRE },
                { couleur: t.formes[0], hauteur: 0.92, silhouette: IVOIRE },
                { couleur: MOCHA, hauteur: 0.74, silhouette: IVOIRE },
                { couleur: t.formes[1], hauteur: 1, silhouette: IVOIRE },
              ]}
            />
          </div>
        }
      />
    );
  },
  alt: (d) => altStandard(d.titre, undefined, "Quatre silhouettes dans des arches colorées"),
};
