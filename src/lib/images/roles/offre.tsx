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

/** Une offre se dit en mots, jamais en prix (règle de toute image). */
export const offre: Gabarit<"offre"> = {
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
            kicker={libelleRubrique(d.rubrique) ?? "Offre"}
          />
        }
        visuel={visuelDe(d.visuel, ctx, {
          touche,
          sombre: estSombre("ivoire"),
          graine: `offre|${d.titre}`,
          motifParDefaut: "vagues",
        })}
      />
    );
  },
  alt: (d) =>
    altStandard(
      `Offre Axion-IA.com : ${d.titre}`,
      d.visuel,
      "Bandes colorées aux couleurs de la charte",
    ),
};
