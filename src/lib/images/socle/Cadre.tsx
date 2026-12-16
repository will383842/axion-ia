import type { ReactElement, ReactNode } from "react";

import {
  BLANC,
  ENCRE,
  GRIS_SUR_MOCHA,
  IVOIRE,
  NOM_MARQUE,
  TOUCHES,
  type NomTouche,
} from "../charte";
import type { Geometrie } from "../formats";

import { abs, flex } from "./style";

export type FondCadre = "ivoire" | "mocha" | "encre";

export const FONDS: Record<FondCadre, { fond: string; texte: string; doux: string }> = {
  // Plaquette validée : toutes les cartes sont sur le panneau encre ; les trois noms restent
  // acceptés par les gabarits mais pointent la même palette.
  ivoire: { fond: ENCRE, texte: BLANC, doux: GRIS_SUR_MOCHA },
  mocha: { fond: ENCRE, texte: BLANC, doux: GRIS_SUR_MOCHA },
  encre: { fond: ENCRE, texte: BLANC, doux: GRIS_SUR_MOCHA },
};

export interface CadreProps {
  geo: Geometrie;
  fond: FondCadre;
  /** Logo officiel en data URI (jamais redessiné). */
  logoSrc: string;
  /** Touche du rôle : couleur du côté droit (dégradé 135°), des lueurs et des étoiles. */
  touche?: NomTouche | undefined;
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
export function Cadre({
  geo,
  fond,
  touche = "brique",
  logoSrc,
  colonne,
  visuel,
}: CadreProps): ReactElement {
  const c = FONDS[fond];
  const { logo, texte, visuel: zone, e } = geo;
  const t = TOUCHES[touche];
  const [f1] = t.formes;
  const dgrad = `linear-gradient(135deg, ${t.surIvoire}, ${t.aplat} 70%, ${f1})`;
  const lueur = Math.round(760 * e);
  const etoile = (x: number, y: number, d: number, couleur: string, opacite: number) => (
    <div style={abs(x, y, d, d, { opacity: opacite })}>
      <svg width={String(d)} height={String(d)} viewBox="0 0 24 24">
        <path d="M12 1l2.6 8.4L23 12l-8.4 2.6L12 23l-2.6-8.4L1 12l8.4-2.6z" fill={couleur} />
      </svg>
    </div>
  );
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
      <div
        data-zone="decor-trame"
        style={abs(0, 0, geo.l, geo.h, {
          backgroundImage: "radial-gradient(rgba(255,255,255,0.13) 2px, transparent 2px)",
          backgroundSize: `${Math.round(26 * e)}px ${Math.round(26 * e)}px`,
        })}
      />
      <div
        data-zone="decor-lueur-1"
        style={abs(-Math.round(200 * e), Math.round(geo.h * 0.49), lueur, lueur, {
          borderRadius: lueur / 2,
          backgroundImage: `radial-gradient(circle, ${t.aplat}99, rgba(20,16,14,0) 68%)`,
        })}
      />
      <div
        data-zone="decor-lueur-2"
        style={abs(Math.round(330 * e), -Math.round(260 * e), lueur, lueur, {
          borderRadius: lueur / 2,
          backgroundImage: `radial-gradient(circle, ${f1}aa, rgba(20,16,14,0) 66%)`,
        })}
      />
      {etoile(zone.x - Math.round(100 * e), Math.round(50 * e), Math.round(64 * e), t.surSombre, 1)}
      {etoile(
        zone.x - Math.round(20 * e),
        geo.h - Math.round(75 * e),
        Math.round(34 * e),
        IVOIRE,
        0.85,
      )}
      <div
        data-zone="visuelle"
        style={abs(zone.x, zone.y, zone.l, zone.h, { overflow: "hidden", background: dgrad })}
      >
        {visuel}
      </div>
      <div
        data-zone="logo"
        style={abs(logo.x, logo.y, logo.l, logo.h, {
          background: BLANC,
          borderRadius: logo.h / 2,
          alignItems: "center",
          justifyContent: "center",
        })}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- rendu Satori, pas de next/image */}
        <img
          alt={NOM_MARQUE}
          src={logoSrc}
          width={Math.round(logo.l * 0.84)}
          height={Math.round(logo.h * 0.7)}
          style={{ width: Math.round(logo.l * 0.84), height: Math.round(logo.h * 0.7) }}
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
