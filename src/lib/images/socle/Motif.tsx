import type { ReactElement } from "react";

import {
  BLANC,
  ENCRE,
  IVOIRE,
  JAUNE_CLAIR,
  MOCHA,
  PECHE_VIVE,
  SAFRAN,
  TOUCHES,
  type NomTouche,
} from "../charte";
import type { Motif as NomMotif } from "../regles";

import { Arches } from "./Arches";
import { abs, flex } from "./style";

export interface MotifProps {
  motif: NomMotif;
  l: number;
  h: number;
  touche: NomTouche;
  /** Panneau sombre (rôles sombres) ou clair. */
  sombre: boolean;
}

/**
 * Illustration de rubrique : aplat de la charte et formes simples (D5, D13, D18, D19). 40 % au
 * moins de vide, jamais de texte, aucun bleu.
 */
export function Motif({ motif, l, h, touche, sombre }: MotifProps): ReactElement {
  const t = TOUCHES[touche];
  const fond = sombre ? MOCHA : t.doux;
  const [f1, f2] = t.formes;
  const m = Math.round(l * 0.09);
  const base = { width: l, height: h, background: fond, position: "relative" as const };

  if (motif === "arches") {
    return (
      <div style={flex({ ...base, alignItems: "flex-end", padding: `0 ${m}px` })}>
        <Arches
          l={l - 2 * m}
          h={Math.round(h * 0.78)}
          arches={[
            { couleur: t.aplat, hauteur: 0.7 },
            { couleur: f1, hauteur: 1 },
            { couleur: sombre ? PECHE_VIVE : f2, hauteur: 0.52 },
          ]}
        />
        <div
          style={abs(Math.round(l * 0.62), Math.round(h * 0.07), 90, 90, {
            borderRadius: 45,
            background: JAUNE_CLAIR,
          })}
        />
      </div>
    );
  }
  if (motif === "soleil") {
    const d = Math.round(l * 0.62);
    return (
      <div style={flex({ ...base, alignItems: "center", justifyContent: "center" })}>
        <div
          style={abs(
            Math.round((l - d * 1.5) / 2),
            Math.round((h - d * 1.5) / 2),
            Math.round(d * 1.5),
            Math.round(d * 1.5),
            { borderRadius: d, background: f1, opacity: 0.35 },
          )}
        />
        <div
          style={abs(Math.round((l - d) / 2), Math.round((h - d) / 2), d, d, {
            borderRadius: d / 2,
            background: `radial-gradient(circle, ${IVOIRE} 0%, ${JAUNE_CLAIR} 55%, ${SAFRAN} 100%)`,
          })}
        />
        <div
          style={abs(m, Math.round(h * 0.72), Math.round(l * 0.34), Math.round(h * 0.28), {
            borderRadius: `${l * 0.17}px ${l * 0.17}px 0 0`,
            background: t.aplat,
          })}
        />
        <div
          style={abs(
            l - m - Math.round(l * 0.26),
            Math.round(h * 0.8),
            Math.round(l * 0.26),
            Math.round(h * 0.2),
            {
              borderRadius: `${l * 0.13}px ${l * 0.13}px 0 0`,
              background: sombre ? IVOIRE : ENCRE,
            },
          )}
        />
      </div>
    );
  }
  if (motif === "galets") {
    const galets: Array<[number, number, number, string]> = [
      [0.1, 0.1, 0.34, t.aplat],
      [0.5, 0.2, 0.26, f1],
      [0.18, 0.5, 0.22, sombre ? PECHE_VIVE : f2],
      [0.55, 0.55, 0.36, sombre ? t.aplat : BLANC],
      [0.12, 0.8, 0.12, JAUNE_CLAIR],
    ];
    return (
      <div style={flex(base)}>
        {galets.map(([x, y, r, c], i) => {
          const d = Math.round(l * r);
          return (
            <div
              key={i}
              style={abs(Math.round(l * x), Math.round(h * y * 0.9), d, d, {
                borderRadius: d / 2,
                background: c,
              })}
            />
          );
        })}
      </div>
    );
  }
  // vagues (D19) : bandes arrondies en diagonale
  const bandes: Array<[number, string]> = [
    [0.12, t.aplat],
    [0.34, f1],
    [0.56, sombre ? PECHE_VIVE : f2],
    [0.78, sombre ? IVOIRE : BLANC],
  ];
  return (
    <div style={flex({ ...base, overflow: "hidden" })}>
      {bandes.map(([y, c], i) => (
        <div
          key={i}
          style={abs(
            -Math.round(l * 0.2),
            Math.round(h * y),
            Math.round(l * 1.5),
            Math.round(h * 0.13),
            {
              borderRadius: 999,
              background: c,
              transform: "rotate(-14deg)",
            },
          )}
        />
      ))}
    </div>
  );
}

const MOTIFS_ORDRE: readonly NomMotif[] = ["arches", "soleil", "galets", "vagues"];

/** Variété sans hasard : le motif dépend d'un texte (même page = même image, pages voisines = images différentes). */
export function motifPour(graine: string): NomMotif {
  let h = 0;
  for (const c of graine) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return MOTIFS_ORDRE[h % MOTIFS_ORDRE.length]!;
}
