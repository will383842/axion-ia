import { ENCRE, IVOIRE, NOM_MARQUE, SAFRAN, TOUCHES } from "../charte";
import { Cadre, Cachet, TrameFrance, POINTS_ILLUSTRATIFS, abs, flex } from "../socle";

import { Colonne, photosDeVisuel, toucheDe, visuelDe, texteSur, type Gabarit } from "./commun";

export const ville: Gabarit<"ville"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e } = geo;
    const touche = toucheDe(d.rubrique);
    const t = TOUCHES[touche];
    const titre = `L'IA pour les entreprises de ${d.ville}`;
    const accent = d.ville.split(/\s+/).at(-1);
    const { l, h } = geo.visuel;
    const cachet = Math.round(180 * e);
    const largeurCarte = Math.round(Math.min(l * 0.86, h * 0.86 * (1000 / 962)));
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
            titre={titre}
            accent={accent}
            kicker="Rendez-vous près de chez vous"
          />
        }
        visuel={
          d.visuel?.type === "photo" ? (
            visuelDe(d.visuel, ctx, { touche, sombre: true, graine: titre })
          ) : (
            <div
              style={flex({
                position: "relative",
                width: l,
                height: h,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <TrameFrance
                l={largeurCarte}
                couleurFond={IVOIRE}
                couleurTrait={t.surIvoire}
                points={POINTS_ILLUSTRATIFS}
                couleurPoint={t.surIvoire}
              />
              <div style={abs(Math.round(l * 0.5), Math.round(h * 0.2), cachet, cachet, {})}>
                <Cachet
                  diametre={cachet}
                  fond={SAFRAN}
                  couleur={ENCRE}
                  texte={d.ville}
                  taille={Math.round((d.ville.length > 10 ? 24 : 30) * e)}
                  angle={-8}
                />
              </div>
            </div>
          )
        }
      />
    );
  },
  alt: (d) => `${NOM_MARQUE} à ${d.ville} : carte de France aux couleurs de la charte.`,
};
