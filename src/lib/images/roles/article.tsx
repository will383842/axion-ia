import { Cadre } from "../socle";

import {
  Colonne,
  altStandard,
  estSombre,
  libelleRubrique,
  photosDeVisuel,
  toucheDe,
  visuelDe,
  type Gabarit,
} from "./commun";

export const article: Gabarit<"article"> = {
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
            kicker={d.categorie ?? libelleRubrique(d.rubrique)}
            ligne={`Par ${d.auteur}`}
          />
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("ivoire"),
          graine: `article|${d.titre}`,
        })}
      />
    );
  },
  alt: (d) => altStandard(`Article Axion-IA.com signé ${d.auteur} : ${d.titre}`, d.visuel),
};
