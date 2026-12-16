import type { ReactElement } from "react";

import { flex } from "./style";

export interface ArcheSpec {
  couleur: string;
  /** Part de la hauteur disponible (0 à 1). */
  hauteur: number;
  /** Silhouette (D7) : tête et épaules d'une couleur, dans l'arche. */
  silhouette?: string | undefined;
}

export interface ArchesProps {
  l: number;
  h: number;
  arches: readonly ArcheSpec[];
  ecart?: number | undefined;
}

/** Rangée d'arches (D5), alignées en bas ; avec silhouette (D7) sans photo. */
export function Arches({ l, h, arches, ecart = 18 }: ArchesProps): ReactElement {
  const w = Math.floor((l - ecart * (arches.length - 1)) / arches.length);
  return (
    <div
      style={flex({ width: l, height: h, alignItems: "flex-end", justifyContent: "space-between" })}
    >
      {arches.map((a, i) => {
        const hA = Math.round(h * a.hauteur);
        return (
          <div
            key={i}
            style={flex({
              width: w,
              height: hA,
              background: a.couleur,
              borderRadius: `${w / 2}px ${w / 2}px 0 0`,
              alignItems: "flex-end",
              justifyContent: "center",
              overflow: "hidden",
            })}
          >
            {a.silhouette ? <Silhouette l={w} h={hA} couleur={a.silhouette} /> : null}
          </div>
        );
      })}
    </div>
  );
}

/** Silhouette (D7) : une tête ronde et des épaules, centrées en bas de leur boîte. */
export function Silhouette({
  l,
  h,
  couleur,
}: {
  l: number;
  h: number;
  couleur: string;
}): ReactElement {
  const tete = Math.round(Math.min(l * 0.36, h * 0.2));
  const epaules = Math.round(Math.min(l * 0.8, h * 0.4));
  return (
    <div
      style={flex({
        width: l,
        height: h,
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "flex-end",
      })}
    >
      <div
        style={flex({
          width: tete,
          height: tete,
          borderRadius: tete / 2,
          background: couleur,
          marginBottom: tete * 0.12,
        })}
      />
      <div
        style={flex({
          width: epaules,
          height: Math.round(epaules * 0.62),
          background: couleur,
          borderRadius: `${epaules / 2}px ${epaules / 2}px 0 0`,
        })}
      />
    </div>
  );
}
