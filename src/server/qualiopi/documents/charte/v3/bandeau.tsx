/**
 * Charte v3 — bandeau brique en dégradé avec portails, trait ondulé et logo ; bandeau réduit sur
 * les pages suivantes. Fonctions PURES (aucun hook). NE PAS "use client".
 */

import React from "react";
import {
  Circle,
  Defs,
  Image,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { lireLogo } from "../v2/logo";
import { CHARTE3_COULEURS as C, FIN_DE_DEGRADE } from "./couleurs";
import { CHARTE3_MESURES as M, mm } from "./typo";

const LARGEUR_A4 = 210;

/** Arche : rectangle surmonté d'un demi-cercle (unités : mm du bandeau). */
function arche(cx: number, base: number, w: number, h: number): string {
  const r = w / 2;
  return `M${cx - r} ${base}V${base - h + r}A${r} ${r} 0 0 1 ${cx + r} ${base - h + r}V${base}Z`;
}

const COUCHES: ReadonlyArray<readonly [number, number, string]> = [
  [66, 112, "v3g1"],
  [53, 98, "v3g2"],
  [40, 84, "v3g3"],
  [27, 70, "v3g4"],
];

function portail(cx: number, base: number, e: number, soleil: boolean): React.ReactElement[] {
  const formes = COUCHES.map(([w, h, id], i) => (
    <Path
      key={`${cx}-${i}`}
      d={arche(cx, base, w * e, h * e)}
      fill={`url(#${id})`}
      stroke={C.clair}
      strokeWidth={0.9 * e}
    />
  ));
  if (soleil) {
    formes.push(
      <Circle key={`${cx}-s`} cx={cx} cy={base - 26 * e} r={9.5 * e} fill="url(#v3so)" />,
    );
  }
  return formes;
}

function degrade(id: string, haut: string, bas: string): React.ReactElement {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor={haut} />
      <Stop offset="1" stopColor={bas} />
    </LinearGradient>
  );
}

function defs(): React.ReactElement {
  return (
    <Defs>
      <LinearGradient id="v3br" x1="0" y1="0" x2="0.6" y2="1">
        <Stop offset="0" stopColor={C.briqueProfonde} />
        <Stop offset="0.55" stopColor={C.brique} />
        <Stop offset="1" stopColor={FIN_DE_DEGRADE} />
      </LinearGradient>
      <RadialGradient id="v3so" cx="0.38" cy="0.36" r="0.68">
        <Stop offset="0" stopColor={C.jauneClair} />
        <Stop offset="0.38" stopColor={C.safran} />
        <Stop offset="1" stopColor={C.braise} />
      </RadialGradient>
      {degrade("v3g1", C.prune, C.framboise)}
      {degrade("v3g2", C.framboiseVif, C.framboise)}
      {degrade("v3g3", C.mandarine, C.braise)}
      {degrade("v3g4", C.pecheClaire, C.peche)}
    </Defs>
  );
}

function Logo(): React.ReactElement {
  const logo = lireLogo("clair");
  if (!logo) {
    return (
      <Text style={{ fontSize: 16, fontWeight: 800, color: C.clair, lineHeight: 1.2 }}>
        Axion-IA.com
      </Text>
    );
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
    <Image
      src={logo.src}
      style={{ width: M.logoLargeur, height: M.logoLargeur / logo.proportion }}
    />
  );
}

/** Le sous-titre tient sur deux lignes : au-delà, le nom est abrégé (il est repris en entier plus bas). */
const NOM_BANDEAU_MAX = 55;

export function nomBandeau(nom: string): string {
  if (nom.length <= NOM_BANDEAU_MAX) return nom;
  const debut = nom.slice(0, NOM_BANDEAU_MAX);
  const espace = debut.lastIndexOf(" ");
  return `${(espace > NOM_BANDEAU_MAX / 2 ? debut.slice(0, espace) : debut).trimEnd()}…`;
}

export interface BandeauProps {
  /** « Votre » */
  titre: string;
  /** Le mot en Fraunces italique : « devis », « facture », « avoir ». */
  mot: string;
  sousTitre: string;
}

/** Bandeau de la première page (absolu, en tête de page : il ne prend pas de place dans le flux). */
export function Bandeau({ titre, mot, sousTitre }: BandeauProps): React.ReactElement {
  return (
    <View
      style={{ position: "absolute", top: 0, left: 0, width: mm(LARGEUR_A4), height: M.bandeau }}
    >
      <Svg width={mm(LARGEUR_A4)} height={M.bandeau} viewBox="0 0 210 47">
        {defs()}
        <Path d="M0 0H210V47H14A14 14 0 0 1 0 33Z" fill="url(#v3br)" />
        {portail(176, 47, 0.36, true)}
        {portail(149, 47, 0.23, false)}
        <Path
          d="M118 14q5-5 10 0t10 0"
          fill="none"
          stroke={C.safran}
          strokeWidth={1}
          strokeLinecap="round"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: M.margeCote,
          top: mm(5),
          width: mm(138) - M.margeCote,
        }}
      >
        <Logo />
        <Text
          style={{
            fontSize: 25,
            fontWeight: 800,
            letterSpacing: -1,
            lineHeight: 1.15,
            color: C.clair,
            marginTop: mm(2),
          }}
        >
          {`${titre} `}
          <Text
            style={{
              fontFamily: QUALIOPI_BRAND_FONTS.serif,
              fontStyle: "italic",
              fontWeight: 400,
              letterSpacing: 0,
              color: C.jauneClair,
            }}
          >
            {mot}
          </Text>
        </Text>
        <Text style={{ fontSize: 9, fontWeight: 700, color: C.clair, lineHeight: 1.3 }}>
          {sousTitre}
        </Text>
      </View>
    </View>
  );
}

/**
 * Bandeau réduit des pages suivantes. Fixe et peint AVANT le grand bandeau : sur la première page il
 * est entièrement recouvert, et son texte n'y est pas écrit.
 */
export function BandeauReduit({ libelle }: { libelle: string }): React.ReactElement {
  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        width: mm(LARGEUR_A4),
        height: M.bandeauReduit,
      }}
      fixed
    >
      <Svg width={mm(LARGEUR_A4)} height={M.bandeauReduit} viewBox="0 0 210 16">
        {defs()}
        <Path d="M0 0H210V16H8A8 8 0 0 1 0 8Z" fill="url(#v3br)" />
        {portail(195, 16, 0.12, true)}
        <Path
          d="M165 7q4-4 8 0t8 0"
          fill="none"
          stroke={C.safran}
          strokeWidth={0.8}
          strokeLinecap="round"
        />
      </Svg>
      <View style={{ position: "absolute", left: M.margeCote, top: mm(2.2) }}>
        <Logo />
      </View>
      <Text
        style={{
          position: "absolute",
          left: mm(60),
          width: mm(95),
          top: mm(5.5),
          fontSize: 10,
          fontWeight: 800,
          color: C.clair,
          lineHeight: 0,
        }}
        render={({ pageNumber }) => (pageNumber > 1 ? libelle : "")}
        fixed
      />
    </View>
  );
}
