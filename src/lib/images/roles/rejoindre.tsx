import { ENCRE, IVOIRE, SAFRAN } from "../charte";
import { Arches, CarteInclinee, Cadre, abs, flex } from "../socle";

import { Colonne, altStandard, toucheDe, type Gabarit } from "./commun";

export const rejoindre: Gabarit<"rejoindre"> = {
  fond: () => "encre",
  photos: () => [],
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { l, h } = geo.visuel;
    const { e } = geo;
    const touche = toucheDe(d.rubrique);
    const m = Math.round(l * 0.08);
    return (
      <Cadre
        touche={touche}
        geo={geo}
        fond="encre"
        logoSrc={ctx.logoSrc}
        colonne={
          <Colonne
            geo={geo}
            fond="encre"
            touche={touche}
            titre={d.titre}
            accent={d.accent}
            sousTitre={d.sousTitre}
          />
        }
        visuel={
          <div
            style={flex({
              position: "relative",
              width: l,
              height: h,
              background: SAFRAN,
              alignItems: "flex-end",
              padding: `0 ${m}px`,
            })}
          >
            <Arches
              l={l - 2 * m}
              h={Math.round(h * 0.6)}
              arches={[
                { couleur: ENCRE, hauteur: 0.8 },
                { couleur: IVOIRE, hauteur: 1 },
                { couleur: ENCRE, hauteur: 0.6 },
              ]}
            />
            <div style={abs(m, Math.round(h * 0.1), l - 2 * m, Math.round(h * 0.2), {})}>
              <CarteInclinee
                l={l - 2 * m}
                h={Math.round(h * 0.2)}
                fond={IVOIRE}
                angle={-3}
                ombre={ENCRE}
                enfants={
                  <div
                    style={flex({ fontWeight: 800, fontSize: Math.round(36 * e), color: ENCRE })}
                  >
                    Partout en France
                  </div>
                }
              />
            </div>
          </div>
        }
      />
    );
  },
  alt: (d) => altStandard(d.titre, undefined, "Carte inclinée et arches sur fond safran"),
};
