// Les briques communes des pages sur mesure S08, S09 et S10 : fond du hero (dégradés, anneau, arche, liseré de la
// personne), titre à accent en italique avec son coup de pinceau, pastille « Sur devis », bande safran en biais,
// tuiles, pastilles inclinées, frise. Toutes les positions sont en mm depuis le bord FINI de la fiche (`fp` s'ajoute
// ici une seule fois) ; les fonds vont jusqu'au bord de la page, le contenu reste à `marge + fp`.

import {
  ClipPath,
  Circle,
  Defs,
  Ellipse,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type { ReactNode } from "react";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import { C, F, GRAS, Logo, mm } from "../fiche-pdf-primitives";
import type { ModeleFiche } from "../modele-fiche";

const MM_PT = 25.4 / 72;

/** Jamais de césure : le navigateur de la maquette ne coupe pas les mots, le PDF non plus. */
export const SANS_COUPURE = (mot: string): string[] => [mot];

/** Chemin d'un rectangle à coins arrondis (le clip d'un `Rect` à `rx` n'est pas fiable dans react-pdf). */
export function cheminArrondi(x: number, y: number, w: number, h: number, r: number): string {
  const q = Math.min(r, w / 2, h / 2);
  return `M ${x + q} ${y} H ${x + w - q} A ${q} ${q} 0 0 1 ${x + w} ${y + q} V ${y + h - q} A ${q} ${q} 0 0 1 ${x + w - q} ${y + h} H ${x + q} A ${q} ${q} 0 0 1 ${x} ${y + h - q} V ${y + q} A ${q} ${q} 0 0 1 ${x + q} ${y} Z`;
}

/**
 * Le relief sous une carte : quelques rectangles arrondis translucides, décalés vers le bas, qui approchent le
 * flou doux de la maquette (sans effet de flou : le PDF reste vectoriel). À poser en premier dans la carte.
 */
export function Relief({
  w,
  h,
  r,
  decalage = 2.6,
  alpha = 0.2,
  couleur = C.encre,
}: {
  w: number;
  h: number;
  r: number;
  decalage?: number;
  alpha?: number;
  couleur?: string;
}) {
  const N = 5;
  const marge = 4;
  return (
    <Svg
      viewBox={`0 0 ${mm(w + 2 * marge)} ${mm(h + 2 * marge + decalage)}`}
      style={{
        position: "absolute",
        left: -mm(marge),
        top: -mm(marge),
        width: mm(w + 2 * marge),
        height: mm(h + 2 * marge + decalage),
      }}
    >
      {Array.from({ length: N }, (_, i) => {
        const f = (i + 1) / N; // 0,2 (grand, très flou) -> 1 (petit, net)
        const e = 1.6 * (1 - f); // débord du flou
        const inset = 1.4; // l'ombre se resserre sur les côtés (spread négatif)
        return (
          <Path
            key={i}
            d={cheminArrondi(
              mm(marge + inset - e),
              mm(marge + decalage * f * 0.9 - e + 0.4),
              mm(w - 2 * inset + 2 * e),
              mm(h - 1 - decalage * 0.3 + 2 * e),
              mm(r - 1 + e),
            )}
            fill={couleur}
            fillOpacity={alpha / N}
          />
        );
      })}
    </Svg>
  );
}

/** Un bloc posé à (x, y) mm du bord fini, large de `w` mm. */
export function Pose({
  fp,
  x,
  y,
  w,
  h,
  children,
}: {
  fp: number;
  x: number;
  y: number;
  w?: number;
  h?: number;
  children: ReactNode;
}) {
  return (
    <View
      style={{
        position: "absolute",
        left: mm(fp + x),
        top: mm(fp + y),
        ...(w === undefined ? {} : { width: mm(w) }),
        ...(h === undefined ? {} : { height: mm(h) }),
      }}
    >
      {children}
    </View>
  );
}

/**
 * Une lueur elliptique qui s'éteint du centre vers le bord (`alpha` au centre, 0 à la lisière) : des ellipses
 * emboîtées, de plus en plus transparentes, qui reproduisent le dégradé radial elliptique de la maquette.
 */
function Lueur({
  cx,
  cy,
  rx,
  ry,
  couleur,
  alpha,
  clip,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  couleur: string;
  alpha: number;
  clip: string;
}) {
  const N = 48;
  // Couche j : l'ellipse de rayon (N - j) / N, posée après les plus grandes. T(j) : opacité visée dans l'anneau j
  // (0 à la lisière, `alpha` au centre) ; la couche j ajoute ce qu'il manque : 1 - (1 - T(j)) / (1 - T(j - 1)).
  const T = (j: number): number => (j < 0 ? 0 : (alpha * (j + 0.5)) / N);
  const couches = Array.from({ length: N }, (_, j) => ({
    k: j,
    a: 1 - (1 - T(j)) / (1 - T(j - 1)),
  }));
  return (
    <>
      {couches.map(({ k, a }) => (
        <Ellipse
          key={k}
          cx={cx}
          cy={cy}
          rx={(rx * (N - k)) / N}
          ry={(ry * (N - k)) / N}
          fill={couleur}
          fillOpacity={Math.max(0, a)}
          clipPath={`url(#${clip})`}
        />
      ))}
    </>
  );
}

/** Le décor du hero d'une maquette : le même fond sombre que S02 / S03, un anneau, une arche facultative. */
export function FondHero({
  l,
  h,
  fp,
  m,
  anneau,
  arche = false,
}: {
  l: number;
  h: number;
  fp: number;
  m: ModeleFiche;
  /** Anneau en haut à droite : centre (mm depuis le bord fini), rayon du trait, épaisseur, opacité. */
  anneau: { cx: number; cy: number; r: number; w: number; opacite: number; couleur: string };
  arche?: boolean;
}) {
  const W = mm(l + 2 * fp);
  const HH = mm(h + fp);
  const dx = mm(fp);
  // Dégradé à 160 degrés (CSS) sur la boîte FINIE du hero : ligne de longueur |l·sin| + |h·cos|.
  const sin = Math.sin((160 * Math.PI) / 180);
  const cos = -Math.cos((160 * Math.PI) / 180);
  const demi = mm(l * sin + h * cos) / 2;
  const gx = dx + mm(l) / 2;
  const gy = dx + mm(h) / 2;
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
    >
      <Defs>
        <LinearGradient
          id="flyerFond"
          gradientUnits="userSpaceOnUse"
          x1={gx - sin * demi}
          y1={gy - cos * demi}
          x2={gx + sin * demi}
          y2={gy + cos * demi}
        >
          <Stop offset="0" stopColor={C.encre} />
          <Stop offset="1" stopColor={C.mocha} />
        </LinearGradient>
        <ClipPath id="flyerClipHero">
          <Rect x={0} y={0} width={W} height={HH} />
        </ClipPath>
      </Defs>
      <Rect x={0} y={0} width={W} height={HH} fill="url(#flyerFond)" />
      <Lueur
        cx={dx + mm(l)}
        cy={dx}
        rx={mm(84)}
        ry={mm(56)}
        couleur={C.brique}
        alpha={0.9}
        clip="flyerClipHero"
      />
      <Lueur
        cx={dx}
        cy={HH}
        rx={mm(63)}
        ry={mm(42)}
        couleur={C.corail}
        alpha={0.45}
        clip="flyerClipHero"
      />
      <Circle
        cx={dx + mm(anneau.cx)}
        cy={dx + mm(anneau.cy)}
        r={mm(anneau.r)}
        fill="none"
        stroke={anneau.couleur}
        strokeOpacity={anneau.opacite}
        strokeWidth={mm(anneau.w)}
        clipPath="url(#flyerClipHero)"
      />
      {arche ? (
        <>
          {/* Demi-disque safran de 30 mm, avec son demi-disque brique de 16 mm, posé sur le bas du hero. */}
          <Path
            d={`M ${dx + mm(l - 42)} ${HH} A ${mm(15)} ${mm(15)} 0 0 1 ${dx + mm(l - 12)} ${HH} Z`}
            fill={C.safran}
            fillOpacity={0.92}
          />
          <Path
            d={`M ${dx + mm(l - 35)} ${HH} A ${mm(8)} ${mm(8)} 0 0 1 ${dx + mm(l - 19)} ${HH} Z`}
            fill={C.brique}
          />
        </>
      ) : null}
      {m.couleurs.liseré ? (
        <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
      ) : null}
    </Svg>
  );
}

export function LogoHero({ fp, x, y, h }: { fp: number; x: number; y: number; h: number }) {
  return (
    <Pose fp={fp} x={x} y={y}>
      <Logo hauteur={h} />
    </Pose>
  );
}

/** La pastille safran « Sur devis · partout en France », inclinée de 2 degrés. */
export function PastilleSur({
  fp,
  x,
  y,
  texte,
}: {
  fp: number;
  x: number;
  y: number;
  texte: string;
}) {
  return (
    <Pose fp={fp} x={x} y={y}>
      <View
        style={{
          backgroundColor: C.safran,
          borderRadius: 99,
          paddingVertical: mm(1.2),
          paddingHorizontal: mm(4.5),
          transform: "rotate(-2deg)",
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            lineHeight: 1.3,
            color: C.encre,
          }}
        >
          {txt(texte)}
        </Text>
      </View>
    </Pose>
  );
}

export interface SegmentTitre {
  texte: string;
  accent?: boolean;
}

/**
 * Une ligne du titre (Manrope gras, serré) ; le mot d'accent est en Fraunces italique, miel, souligné d'un coup de
 * pinceau braise. La ligne est posée en rangée : le pinceau suit la largeur réelle du mot.
 */
export function LigneTitre({
  fp,
  x,
  y,
  taille,
  segments,
  decalageAccent = 0,
}: {
  fp: number;
  x: number;
  y: number;
  taille: number;
  segments: SegmentTitre[];
  /** Ajustement vertical (mm) du mot d'accent, dont la police n'a pas la même ligne de base. */
  decalageAccent?: number;
}) {
  const lh = 1.02;
  const espace = taille * 0.25 - 0.04 * taille;
  return (
    <Pose fp={fp} x={x} y={y}>
      <View style={{ flexDirection: "row", alignItems: "flex-start" }}>
        {segments.map((s, i) =>
          s.accent ? (
            <View key={i} style={{ position: "relative", marginTop: mm(decalageAccent) }}>
              <Text
                style={{
                  fontFamily: F.serif,
                  fontStyle: "italic",
                  fontWeight: "normal",
                  fontSize: taille,
                  lineHeight: lh,
                  letterSpacing: -0.045 * taille,
                  color: C.miel,
                }}
              >
                {txt(s.texte)}
              </Text>
              <View
                style={{
                  position: "absolute",
                  left: "-2%",
                  width: "104%",
                  top: mm(taille * lh * MM_PT - 1.4 - decalageAccent * 0),
                  height: mm(3.2),
                }}
              >
                <Svg
                  viewBox="0 0 100 12"
                  preserveAspectRatio="none"
                  style={{ width: "100%", height: "100%" }}
                >
                  <Path
                    d="M2 9 C 25 2, 62 1, 98 6"
                    fill="none"
                    stroke={C.braise}
                    strokeWidth={2.6}
                    strokeLinecap="round"
                  />
                </Svg>
              </View>
            </View>
          ) : (
            <Text
              key={i}
              style={{
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: taille,
                lineHeight: lh,
                letterSpacing: -0.04 * taille,
                color: C.ivoireClair,
                marginRight: s.texte.endsWith(" ") ? espace : 0,
              }}
            >
              {txt(s.texte.trimEnd())}
            </Text>
          ),
        )}
      </View>
    </Pose>
  );
}

export function Chapo({
  fp,
  x,
  y,
  w,
  texte,
}: {
  fp: number;
  x: number;
  y: number;
  w: number;
  texte: string;
}) {
  return (
    <Pose fp={fp} x={x} y={y} w={w}>
      <Text
        hyphenationCallback={SANS_COUPURE}
        style={{
          fontFamily: F.sans,
          fontWeight: GRAS,
          fontSize: 13,
          lineHeight: 1.3,
          color: C.ivoireClair,
        }}
      >
        {txt(texte)}
      </Text>
    </Pose>
  );
}

/** Titre de bloc : Manrope gras 15 pt serré, mot d'accent en Fraunces italique. */
export function TitreH2({
  fp,
  x,
  y,
  avant,
  accent,
  couleur,
  taille = 15,
}: {
  fp: number;
  x: number;
  y: number;
  avant: string;
  accent: string;
  couleur: string;
  taille?: number;
}) {
  return (
    <Pose fp={fp} x={x} y={y}>
      <Text
        style={{
          fontFamily: F.sans,
          fontWeight: GRAS,
          fontSize: taille,
          lineHeight: 1.1,
          letterSpacing: -0.03 * taille,
          color: C.texte,
        }}
      >
        {txt(avant)}
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontWeight: "normal",
            letterSpacing: 0.01 * taille,
            color: couleur,
          }}
        >
          {txt(accent)}
        </Text>
      </Text>
    </Pose>
  );
}

/** La bande safran en biais (haut et bas), avec son disque braise coupé ; `h` = hauteur de la boîte. */
export function BandeSafran({
  l,
  y,
  h,
  fp,
  disque,
}: {
  l: number;
  y: number;
  h: number;
  fp: number;
  /** Rayon (mm) du disque braise posé en haut à droite. */
  disque: number;
}) {
  const W = mm(l + 2 * fp);
  const HH = mm(h);
  const b = mm(3);
  const dx = mm(fp);
  const pente = (x: number): number => (b * (x - dx)) / mm(l);
  const pts = `0,${pente(0)} ${W},${pente(W)} ${W},${HH} 0,${HH - b + pente(0)}`;
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: mm(fp + y), width: W, height: HH }}
    >
      <Defs>
        <ClipPath id="flyerClipBande">
          <Polygon points={pts} />
        </ClipPath>
      </Defs>
      <Polygon points={pts} fill={C.safran} />
      <Circle
        cx={dx + mm(l + 12 - disque)}
        cy={mm(-14 + disque)}
        r={mm(disque)}
        fill={C.braise}
        fillOpacity={0.9}
        clipPath="url(#flyerClipBande)"
      />
    </Svg>
  );
}

export interface StyleTuile {
  fond: string;
  texte: string;
  disque: string;
  numero: string;
}

/** Une tuile numérotée : disque de 9 mm, titre gras, texte. */
export function Tuile({
  fp,
  x,
  y,
  w,
  h,
  style,
  n,
  titre,
  texte,
  retrait = 0,
}: {
  fp: number;
  x: number;
  y: number;
  w: number;
  h: number;
  style: StyleTuile;
  n: string;
  titre: string;
  texte: string;
  /** Retrait (mm) à droite du texte : le navigateur de la maquette coupe parfois une ligne plus tôt. */
  retrait?: number;
}) {
  return (
    <Pose fp={fp} x={x} y={y} w={w} h={h}>
      <Relief w={w} h={h} r={5} alpha={0.34} />
      <View
        style={{
          width: mm(w),
          height: mm(h),
          borderRadius: mm(5),
          backgroundColor: style.fond,
          paddingVertical: mm(3),
          paddingLeft: mm(4.5),
          paddingRight: mm(4.5 + retrait),
        }}
      >
        <View
          style={{
            width: mm(9),
            height: mm(9),
            borderRadius: 99,
            backgroundColor: style.disque,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 13, color: style.numero }}>
            {n}
          </Text>
        </View>
        <Text
          hyphenationCallback={SANS_COUPURE}
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 13.5,
            lineHeight: 1.1,
            letterSpacing: -0.03 * 13.5,
            marginTop: mm(0.7),
            color: style.texte,
          }}
        >
          {txt(titre)}
        </Text>
        <Text
          hyphenationCallback={SANS_COUPURE}
          style={{
            fontFamily: F.sans,
            fontWeight: 500,
            fontSize: 10.5,
            lineHeight: 1.35,
            marginTop: mm(2.1),
            color: style.texte,
          }}
        >
          {txt(texte)}
        </Text>
      </View>
    </Pose>
  );
}

export interface StylePastille {
  fond: string;
  texte: string;
  angle: number;
}

/** Une rangée de pastilles inclinées (11 pt gras), à (x, y) ; elles passent à la ligne si la largeur manque. */
export function RangPastilles({
  fp,
  x,
  y,
  w,
  libelles,
  styles,
  paddingV,
  paddingH = 4,
}: {
  fp: number;
  x: number;
  y: number;
  w: number;
  libelles: string[];
  styles: StylePastille[];
  paddingV: number;
  paddingH?: number;
}) {
  return (
    <Pose fp={fp} x={x} y={y} w={w}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: mm(2.5) }}>
        {libelles.map((p, i) => {
          const st = styles[i % styles.length] as StylePastille;
          return (
            <View
              key={i}
              style={{
                backgroundColor: st.fond,
                borderRadius: 99,
                paddingVertical: mm(paddingV),
                paddingHorizontal: mm(paddingH),
                transform: `rotate(${st.angle}deg)`,
              }}
            >
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: 11,
                  lineHeight: 1.3,
                  color: st.texte,
                }}
              >
                {txt(p)}
              </Text>
            </View>
          );
        })}
      </View>
    </Pose>
  );
}

/** Une étape de la frise : disque numéroté de 9 mm (anneau safran) puis le texte, centrés. */
export function Etape({
  w,
  h,
  fond,
  texte,
  n,
  libelle,
}: {
  w: number;
  h: number;
  fond: string;
  texte: string;
  n: string;
  libelle: string;
}) {
  return (
    <View style={{ width: mm(w), height: mm(h) }}>
      <Relief w={w} h={h} r={4} decalage={1.8} alpha={0.3} />
      <View
        style={{
          width: mm(w),
          height: mm(h),
          borderRadius: mm(4),
          backgroundColor: fond,
          paddingVertical: mm(2.5),
          paddingHorizontal: mm(3),
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: mm(9),
            height: mm(9),
            borderRadius: 99,
            backgroundColor: C.mocha,
            borderWidth: mm(0.5),
            borderColor: C.safran,
            alignItems: "center",
            justifyContent: "center",
            marginBottom: mm(1.5),
          }}
        >
          <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.miel }}>
            {n}
          </Text>
        </View>
        <Text
          hyphenationCallback={SANS_COUPURE}
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            lineHeight: 1.25,
            textAlign: "center",
            color: texte,
          }}
        >
          {txt(libelle)}
        </Text>
      </View>
    </View>
  );
}
