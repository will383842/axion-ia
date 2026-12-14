import type { ReactElement, ReactNode } from "react";

import {
  BLANC,
  GRIS_SUR_MOCHA,
  IVOIRE,
  IVOIRE_CHAUD,
  MOCHA,
  ENCRE,
  NOM_MARQUE,
  TEXTE,
  TEXTE_DOUX,
} from "../charte";
import type { Geometrie } from "../formats";

import { abs, flex } from "./style";

export type FondCadre = "ivoire" | "mocha" | "encre";

export const FONDS: Record<FondCadre, { fond: string; texte: string; doux: string }> = {
  ivoire: { fond: IVOIRE, texte: TEXTE, doux: TEXTE_DOUX },
  mocha: { fond: MOCHA, texte: IVOIRE_CHAUD, doux: GRIS_SUR_MOCHA },
  encre: { fond: ENCRE, texte: IVOIRE_CHAUD, doux: GRIS_SUR_MOCHA },
};

export interface CadreProps {
  geo: Geometrie;
  fond: FondCadre;
  /** Logo officiel en data URI (jamais redessiné). */
  logoSrc: string;
  /** Contenu de la colonne de texte, au-dessus du pied. */
  colonne: ReactNode;
  /** Visuel : posé dans la zone visuelle, obligatoire. */
  visuel: ReactNode;
}

/**
 * Gabarit parent de TOUTES les images : canevas, logo officiel en haut à gauche (même place partout,
 * c'est la signature de marque), colonne de texte, zone visuelle obligatoire (≥ 35 % de la surface),
 * pied « Axion-IA.com ». Que du flex.
 */
export function Cadre({ geo, fond, logoSrc, colonne, visuel }: CadreProps): ReactElement {
  const c = FONDS[fond];
  const { logo, texte, visuel: zone, e } = geo;
  return (
    <div
      style={flex({
        position: "relative",
        width: geo.l,
        height: geo.h,
        background: c.fond,
        fontFamily: "Manrope",
        color: c.texte,
        overflow: "hidden",
      })}
    >
      <div data-zone="visuelle" style={abs(zone.x, zone.y, zone.l, zone.h, { overflow: "hidden" })}>
        {visuel}
      </div>
      <div
        data-zone="logo"
        style={abs(logo.x, logo.y, logo.l, logo.h, { background: BLANC, borderRadius: logo.h / 2 })}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas de next/image */}
        <img
          alt={NOM_MARQUE}
          src={logoSrc}
          width={logo.l}
          height={logo.h}
          style={{ width: logo.l, height: logo.h }}
        />
      </div>
      <div
        data-zone="texte"
        style={abs(texte.x, texte.y, texte.l, texte.h, {
          flexDirection: "column",
          justifyContent: "space-between",
        })}
      >
        <div style={flex({ flexDirection: "column" })}>{colonne}</div>
        <div
          style={flex({
            fontFamily: "Manrope",
            fontWeight: 700,
            fontSize: Math.round(26 * e),
            color: c.doux,
            lineHeight: 1,
          })}
        >
          {NOM_MARQUE}
        </div>
      </div>
    </div>
  );
}
