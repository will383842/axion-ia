// Barres verticales aux coins arrondis, dégradé léger, un point focalisable par mois (info-bulle CSS).
// SERVEUR, aucun JavaScript. Aucune ligne d'objectif, aucune comparaison.
import { CADRE_BASE, H, L, Survol } from "./AireMois";
import {
  barreArrondie,
  couleurGraphique,
  maximumLisible,
  ordonnee,
  type PointMois,
} from "./echelle";
import { TEXTES_GRAPHIQUES } from "../textes-v10/graphiques";

import { TableauEquivalent } from "./TableauEquivalent";

export function BarresArrondies({
  id,
  titre,
  mois,
  couleur = 1,
  colonne = TEXTES_GRAPHIQUES.colonneValeur,
}: {
  id: string;
  titre: string;
  mois: readonly PointMois[];
  couleur?: number;
  colonne?: string;
}): React.JSX.Element {
  const n = mois.length;
  const { haut, bas } = CADRE_BASE;
  const ymax = maximumLisible(Math.max(...mois.map((m) => m.valeur), 1));
  const xs = Array.from({ length: n }, (_, i) => (L / n) * (i + 0.5));
  const ys = mois.map((m) => ordonnee(m.valeur, { ymax, haut, bas, decalage: 0 }));
  const bw = Math.min(28, (L / n) * 0.62);
  const c = couleurGraphique(couleur);
  return (
    <figure className="m-0 w-full max-w-2xl">
      <div className="relative w-full" style={{ aspectRatio: `${L}/${H}` }}>
        <svg
          viewBox={`0 0 ${L} ${H}`}
          role="img"
          aria-labelledby={`${id}-t`}
          className="block h-auto w-full"
        >
          <title id={`${id}-t`}>{titre}</title>
          <defs>
            <linearGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" style={{ stopColor: c }} stopOpacity="1" />
              <stop offset="1" style={{ stopColor: c }} stopOpacity=".72" />
            </linearGradient>
          </defs>
          <line
            x1={0}
            x2={L}
            y1={bas}
            y2={bas}
            style={{ stroke: "var(--color-border-strong)" }}
            strokeWidth={1.5}
          />
          {mois.map((m, i) =>
            m.valeur > 0 ? (
              <path
                key={m.cle}
                data-barre=""
                d={barreArrondie(xs[i]! - bw / 2, ys[i]!, bw, bas - ys[i]!, 9)}
                fill={`url(#${id}-g)`}
              />
            ) : (
              <path
                key={m.cle}
                data-vide=""
                d={barreArrondie(xs[i]! - bw / 2, bas - 5, bw, 5, 3)}
                style={{ fill: "var(--color-border-strong)" }}
              />
            ),
          )}
          {mois.map((m, i) => (
            <g
              key={`l-${m.cle}`}
              fontSize={14}
              textAnchor="middle"
              style={{ fill: "var(--color-fg-soft)" }}
            >
              <text x={xs[i]!.toFixed(1)} y={H - 8} className="sm:hidden">
                {m.lettre}
              </text>
              {(n <= 6 || (n - 1 - i) % 2 === 0) && (
                <text x={xs[i]!.toFixed(1)} y={H - 8} className="max-sm:hidden">
                  {m.libelle}
                </text>
              )}
            </g>
          ))}
        </svg>
        <Survol mois={mois} xs={xs} ys={ys} />
      </div>
      <TableauEquivalent
        titre={titre}
        colonne={colonne}
        lignes={mois.map((m) => ({ libelle: m.libelle, texte: m.texte }))}
      />
    </figure>
  );
}
