import { Cadre } from "../socle";

import {
  Colonne,
  altStandard,
  estSombre,
  libelleRubrique,
  photosDeVisuel,
  visuelDe,
  type Gabarit,
} from "./commun";

export const service: Gabarit<"service"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const touche = d.ton === "safran" ? "safran" : "mandarine";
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
            kicker={libelleRubrique(d.rubrique)}
          />
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("ivoire"),
          graine: `service|${d.titre}`,
        })}
      />
    );
  },
  alt: (d) => altStandard(`Service Axion-IA.com : ${d.titre}`, d.visuel),
};
