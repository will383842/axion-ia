/**
 * Décor des PDF au dessin 2027 hors du domaine Qualiopi (conditions générales, guide) : couleurs,
 * polices, logo, arches. Même dessin que la charte v3 des pièces, sans rien importer du domaine
 * (garde `qualiopi:isolation-check`). Fonctions pures, rendu serveur exclusif.
 *
 * Les familles de polices portent des noms PROPRES (`AxionSans`, `AxionSerif`) : rien de ce qui est
 * enregistré ici ne change la façon dont devis, factures ou attestations résolvent leurs graisses.
 */
import React from "react";
import fs from "node:fs";
import path from "node:path";
import {
  Circle,
  Defs,
  Font,
  Image,
  LinearGradient,
  Path,
  RadialGradient,
  Stop,
  Text,
} from "@react-pdf/renderer";
import { COULEURS_MARQUE as M } from "@/lib/brand/couleurs-marque";
import { garantirGlyphesJustes } from "@/lib/pdf/glyphes-justes";

export const SANS = "AxionSans";
export const SERIF = "AxionSerif";

/** Palette vive : mêmes valeurs que `--color-pep-*` (charte § 5), vérifiées par `decor-2027.spec.ts`. */
export const PEPS = {
  "pep-framboise": "#b0174a",
  "pep-framboise-vif": "#ff4f7b",
  "pep-framboise-soft": "#ffe3ea",
  "pep-mandarine": "#ff8a4c",
  "pep-mandarine-soft": "#ffe9d2",
  "pep-peche": "#ffcfb0",
  "pep-lime": "#d4efb4",
  "pep-jaune-clair": "#ffd27a",
  "pep-safran": "#ffb000",
  "pep-braise": "#ff5a1f",
  "pep-prune": "#8c1d5e",
} as const;

export const C = {
  fond: M.bg,
  papier: M.paper,
  filet: M["sand-deep"],
  texte: M.fg,
  doux: M["fg-soft"],
  brique: M.terracotta,
  briqueProfonde: M["terracotta-deep"],
  clair: M["mocha-fg"],
  framboise: PEPS["pep-framboise"],
  framboiseVif: PEPS["pep-framboise-vif"],
  rose: PEPS["pep-framboise-soft"],
  mandarine: PEPS["pep-mandarine"],
  pecheClaire: PEPS["pep-mandarine-soft"],
  peche: PEPS["pep-peche"],
  anis: PEPS["pep-lime"],
  jauneClair: PEPS["pep-jaune-clair"],
  safran: PEPS["pep-safran"],
  braise: PEPS["pep-braise"],
  prune: PEPS["pep-prune"],
  /** Vert des pastilles et coches (charte : vert profond). */
  vert: "#1c5b38",
  /** Bas de couverture du guide. */
  nuit: "#4a0f26",
  /** Fin de dégradé brique (« ancien orange », jamais en aplat). */
  finBrique: "#c24a1b",
} as const;

export const mm = (valeur: number): number => (valeur * 72) / 25.4;

/** Aucune coupure de mot en fin de ligne. */
export const SANS_COUPURE = (mot: string): string[] => [mot];

let enregistrees = false;

export function enregistrerPolicesDecor(): void {
  if (enregistrees) return;
  enregistrees = true;
  garantirGlyphesJustes();
  const f = (nom: string): string => path.join(process.cwd(), "public", "fonts", nom);
  Font.register({
    family: SANS,
    fonts: [
      { src: f("Manrope-Regular.ttf"), fontWeight: 400 },
      { src: f("Manrope-Medium.ttf"), fontWeight: 500 },
      { src: f("Manrope-Bold.ttf"), fontWeight: 700 },
      { src: f("Manrope-ExtraBold.ttf"), fontWeight: 800 },
    ],
  });
  Font.register({
    family: SERIF,
    fonts: [
      { src: f("Fraunces-Italic.ttf"), fontWeight: 400, fontStyle: "italic" },
      { src: f("Fraunces-Regular.ttf"), fontWeight: 400 },
    ],
  });
}

// ── Logo officiel (jamais redessiné) ────────────────────────────────────────

const PROPORTION = 1257 / 533;
let logo: Buffer | null = null;

export function Logo({ largeur }: { largeur: number }): React.ReactElement {
  try {
    logo ??= fs.readFileSync(
      path.join(process.cwd(), "public", "logo-axion-ia-rectangle-clair.png"),
    );
  } catch {
    return <Text style={{ fontSize: 14, fontWeight: 800, color: C.texte }}>Axion-IA.com</Text>;
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
    <Image
      src={{ data: logo, format: "png" }}
      style={{ width: largeur, height: largeur / PROPORTION }}
    />
  );
}

// ── Formes vectorielles (unités : mm du viewBox) ────────────────────────────

function degrade(id: string, haut: string, bas: string): React.ReactElement {
  return (
    <LinearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <Stop offset="0" stopColor={haut} />
      <Stop offset="1" stopColor={bas} />
    </LinearGradient>
  );
}

/** Dégradés communs ; à poser en tête de chaque `<Svg>` qui les emploie. */
export function defsDecor(): React.ReactElement {
  return (
    <Defs>
      <LinearGradient id="d7br" x1="0" y1="0" x2="0.6" y2="1">
        <Stop offset="0" stopColor={C.briqueProfonde} />
        <Stop offset="0.55" stopColor={C.brique} />
        <Stop offset="1" stopColor={C.finBrique} />
      </LinearGradient>
      <LinearGradient id="d7nuit" x1="0" y1="0" x2="0" y2="1">
        <Stop offset="0" stopColor={C.prune} />
        <Stop offset="0.6" stopColor={C.framboise} />
        <Stop offset="1" stopColor={C.braise} />
      </LinearGradient>
      <RadialGradient id="d7so" cx="0.38" cy="0.36" r="0.68">
        <Stop offset="0" stopColor={C.jauneClair} />
        <Stop offset="0.38" stopColor={C.safran} />
        <Stop offset="1" stopColor={C.braise} />
      </RadialGradient>
      {degrade("d7g1", C.prune, C.framboise)}
      {degrade("d7g2", C.framboiseVif, C.framboise)}
      {degrade("d7g3", C.mandarine, C.braise)}
      {degrade("d7g4", C.pecheClaire, C.peche)}
    </Defs>
  );
}

const COUCHES: ReadonlyArray<readonly [number, number, string]> = [
  [66, 112, "d7g1"],
  [53, 98, "d7g2"],
  [40, 84, "d7g3"],
  [27, 70, "d7g4"],
];

/** Les arches emboîtées de la marque, avec ou sans soleil. */
export function portail(
  cx: number,
  base: number,
  e: number,
  soleil: boolean,
): React.ReactElement[] {
  const formes = COUCHES.map(([w, h, id], i) => {
    const r = (w * e) / 2;
    const d = `M${cx - r} ${base}V${base - h * e + r}A${r} ${r} 0 0 1 ${cx + r} ${base - h * e + r}V${base}Z`;
    return (
      <Path key={`${cx}-${i}`} d={d} fill={`url(#${id})`} stroke={C.clair} strokeWidth={0.9 * e} />
    );
  });
  if (soleil) {
    formes.push(
      <Circle key={`${cx}-s`} cx={cx} cy={base - 26 * e} r={9.5 * e} fill="url(#d7so)" />,
    );
  }
  return formes;
}

export function vague(x: number, y: number, couleur: string, e = 1): React.ReactElement {
  return (
    <Path
      key={`v${x}-${y}`}
      d={`M${x} ${y}q5-5 10 0t10 0`}
      fill="none"
      stroke={couleur}
      strokeWidth={e}
      strokeLinecap="round"
    />
  );
}

/**
 * Le mot mis en Fraunces italique d'un titre : le premier mot d'au moins quatre lettres qui suit un
 * déterminant (« Automatiser vos devis », « part le temps »). Aucun : le titre reste uni.
 */
export function couperAuMot(titre: string): [string, string, string] {
  const m = /(^|\s)((?:vos|votre|mes|son|ses|les|le|la|des|un|une)\s+)(\p{L}{4,})/iu.exec(titre);
  if (m === null) return [titre, "", ""];
  const debut = m.index + m[1]!.length + m[2]!.length;
  return [titre.slice(0, debut), m[3]!, titre.slice(debut + m[3]!.length)];
}
