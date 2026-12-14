import { BLANC, ENCRE, NOM_MARQUE, TOUCHES } from "../charte";
import { Cadre, TamponLieu, TrameFrance, POINTS_ILLUSTRATIFS, flex } from "../socle";

import {
  Colonne,
  couleurAccent,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  texteSur,
  type Gabarit,
} from "./commun";

export const ville: Gabarit<"ville"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const { geo } = ctx;
    const { e } = geo;
    const touche = toucheDe(d.rubrique);
    const t = TOUCHES[touche];
    const titre = `${NOM_MARQUE} à ${d.ville}`;
    const accent = d.ville.split(/\s+/).length === 1 ? d.ville : undefined;
    const { l, h } = geo.visuel;
    const largeurCarte = Math.round(Math.min(l * 0.86, h * 0.86 * (1000 / 962)));
    return (
      <Cadre
        geo={geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <div style={flex({ flexDirection: "column" })}>
            <div style={flex({ marginBottom: Math.round(20 * e) })}>
              <TamponLieu
                texte={d.departement ?? "Partout en France"}
                couleur={couleurAccent(touche, "ivoire")}
                fond={t.doux}
                taille={Math.round(22 * e)}
              />
            </div>
            <Colonne geo={geo} fond="ivoire" touche={touche} titre={titre} accent={accent} />
          </div>
        }
        visuel={
          d.visuel?.type === "photo" ? (
            visuelDe(d.visuel, ctx, { touche, sombre: false, graine: titre })
          ) : (
            <div
              style={flex({
                width: l,
                height: h,
                background: t.doux,
                alignItems: "center",
                justifyContent: "center",
              })}
            >
              <TrameFrance
                l={largeurCarte}
                couleurFond={texteSur(t.doux) === ENCRE ? BLANC : t.doux}
                couleurTrait={t.aplat}
                points={POINTS_ILLUSTRATIFS}
                couleurPoint={t.aplat}
              />
            </div>
          )
        }
      />
    );
  },
  alt: (d) => `${NOM_MARQUE} à ${d.ville} : carte de France aux couleurs de la charte.`,
};
