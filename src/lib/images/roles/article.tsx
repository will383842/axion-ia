import type { Rubrique } from "../charte";
import type { Motif } from "../regles";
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

/** Illustration de chaque rubrique : une forme de la charte, jamais une photo de tiers. */
export const MOTIF_PAR_RUBRIQUE: Record<Rubrique, Motif> = {
  generale: "arches",
  formation: "soleil",
  audit: "galets",
  automatisation: "vagues",
  conseil: "arches",
  metiers: "galets",
  actualite: "soleil",
  ressources: "vagues",
  evenements: "soleil",
};

/** Les cartes d'article sont toutes en vert (touche `vert`), quelle que soit la rubrique. */
export const article: Gabarit<"article"> = {
  fond: () => "ivoire",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const touche = "vert";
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
          motifParDefaut: MOTIF_PAR_RUBRIQUE[d.rubrique],
        })}
      />
    );
  },
  alt: (d) => altStandard(`Article Axion-IA.com signé ${d.auteur} : ${d.titre}`, d.visuel),
};
