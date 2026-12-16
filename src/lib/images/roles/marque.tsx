import { NOM_MARQUE } from "../charte";
import { Cadre } from "../socle";

import {
  Colonne,
  altStandard,
  estSombre,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  type Gabarit,
} from "./commun";

export const marque: Gabarit<"marque"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const touche = toucheDe(d.rubrique);
    return (
      <Cadre
        touche={touche}
        geo={ctx.geo}
        fond="ivoire"
        logoSrc={ctx.logoSrc}
        colonne={
          <Colonne
            geo={ctx.geo}
            fond="ivoire"
            touche={touche}
            titre={d.titre}
            accent={d.accent}
            sousTitre={d.sousTitre}
          />
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("ivoire"),
          graine: d.titre,
          motifParDefaut: "arches",
        })}
      />
    );
  },
  alt: (d) =>
    altStandard(`${NOM_MARQUE}, ${d.titre}`, d.visuel, "Arches aux couleurs de la charte"),
};
