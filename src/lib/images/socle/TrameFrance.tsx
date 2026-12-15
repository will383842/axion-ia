import type { ReactElement } from "react";

// Contour de la France métropolitaine (IGN, Licence Ouverte) : fichier généré, sans aucun import.
import { FOND_FRANCE_PATH } from "../../../components/equipe/fond-france";

import { flex } from "./style";

/** Repère du tracé (`src/lib/equipe/geo.ts` : 1000 × 962). */
const L = 1000;
const H = 962;

export interface TrameFranceProps {
  /** Largeur du dessin ; la hauteur en découle. */
  l: number;
  couleurFond: string;
  couleurTrait: string;
  /** Points de villes (repère 0..1000 × 0..962). Aucune adresse, jamais de visage. */
  points?: ReadonlyArray<{ x: number; y: number }> | undefined;
  couleurPoint: string;
  /** Point mis en avant (la ville de la personne). */
  sien?: { x: number; y: number } | undefined;
  couleurSien?: string | undefined;
}

/** Carte de France en trame : contour, points de villes et un point mis en avant. */
export function TrameFrance({
  l,
  couleurFond,
  couleurTrait,
  points = [],
  couleurPoint,
  sien,
  couleurSien,
}: TrameFranceProps): ReactElement {
  const h = Math.round((l * H) / L);
  return (
    <div style={flex({ width: l, height: h })}>
      <svg width={String(l)} height={String(h)} viewBox={`0 0 ${L} ${H}`}>
        <path
          d={FOND_FRANCE_PATH}
          fill={couleurFond}
          stroke={couleurTrait}
          strokeWidth="6"
          strokeLinejoin="round"
        />
        {points.map((p, i) => (
          <circle key={i} cx={String(p.x)} cy={String(p.y)} r="16" fill={couleurPoint} />
        ))}
        {sien ? (
          <circle
            key="halo"
            cx={String(sien.x)}
            cy={String(sien.y)}
            r="46"
            fill={couleurSien ?? couleurPoint}
            fillOpacity="0.35"
          />
        ) : null}
        {sien ? (
          <circle
            key="sien"
            cx={String(sien.x)}
            cy={String(sien.y)}
            r="26"
            fill={couleurSien ?? couleurPoint}
            stroke={couleurTrait}
            strokeWidth="8"
          />
        ) : null}
      </svg>
    </div>
  );
}

/** Villes d'illustration (repère de la carte) : Lille, Paris, Nantes, Lyon, Bordeaux, Marseille, Toulouse, Strasbourg. */
export const POINTS_ILLUSTRATIFS: ReadonlyArray<{ x: number; y: number }> = [
  { x: 560, y: 70 },
  { x: 520, y: 215 },
  { x: 270, y: 330 },
  { x: 640, y: 560 },
  { x: 290, y: 600 },
  { x: 700, y: 790 },
  { x: 420, y: 760 },
  { x: 800, y: 215 },
];
