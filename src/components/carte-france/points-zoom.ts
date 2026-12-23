/**
 * Personnes à regrouper par le zoom de la carte de référence, tirées de `preparerCarte` : la métropole seulement,
 * chacune à sa position RÉELLE (celle de sa ville), jamais décalée en couronne. Une seule fabrique pour le panneau
 * des pages vitrines et pour la carte du hub.
 */
import type { DonneesCarte } from "@/components/equipe/carte-donnees";

import type { PointZoom } from "./zoom-logique";

export function pointsZoomDe(d: DonneesCarte): PointZoom[] {
  return d.amas
    .filter((a) => a.outreMer === null)
    .flatMap((a) =>
      a.personnes.map((f) => {
        const p = a.positions[f.slug] ?? a.centre;
        return { id: f.slug, x: p.x, y: p.y, lieu: a.lieux[f.slug] ?? a.libelle, ancre: a.ancre };
      }),
    );
}
