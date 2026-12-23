import type { Rubrique } from "../charte";
import type { Motif } from "../regles";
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

/**
 * Carte d'article (charte § 10, style unique des cartes) : fond encre, trame de points, deux
 * lueurs, deux étoiles, logo sur pilule blanche (tout cela vient de `Cadre`), côté droit en
 * dégradé de la couleur de la rubrique (touche § 5.2), jamais le vert pour toutes.
 */
export const article: Gabarit<"article"> = {
  fond: () => "encre",
  photos: (d) => photosDeVisuel(d.visuel),
  arbre: (d, ctx) => {
    const touche = toucheDe(d.rubrique);
    return (
      <Cadre
        touche={touche}
        geo={ctx.geo}
        fond="encre"
        logoSrc={ctx.logoSrc}
        colonne={
          <Colonne
            geo={ctx.geo}
            fond="encre"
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
          sombre: estSombre("encre"),
          graine: `article|${d.titre}`,
          motifParDefaut: MOTIF_PAR_RUBRIQUE[d.rubrique],
        })}
      />
    );
  },
  alt: (d) => altStandard(`Article Axion-IA.com signé ${d.auteur} : ${d.titre}`, d.visuel),
};
