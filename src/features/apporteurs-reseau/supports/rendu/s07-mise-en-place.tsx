// S07 « Mettre l'IA au travail » : la page SUR MESURE, calquée sur la maquette validée par Will
// (`docs/maquettes-reference/fiches/S07-mise-en-place.html`). Tout est placé en millimètres depuis le bord FINI de
// l'A4 (210 × 297) : `fp` (fond perdu) ne décale que ce qui touche le bord. Limites assumées, côté impression :
// ni ombres portées ni motif de points (remplacés par un léger relief, ou omis).
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";

import {
  ClipPath,
  Circle,
  Defs,
  Ellipse,
  Font,
  LinearGradient,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type { TextProps, ViewProps } from "@react-pdf/renderer";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import {
  C,
  CodeQr,
  F,
  GRAS,
  H,
  ICONES,
  L,
  Logo,
  Pied,
  geometrieQr,
  mm,
  themeMaquette,
  ContactAxion,
} from "../fiche-pdf-primitives";
import {
  CACHET_S07,
  ETAPES_S07,
  FORMATS_S07,
  PASTILLE_S07,
  TITRE_ETAPES_S07,
  TITRE_FORMATS_S07,
  TITRE_TUILES_S07,
  ficheMiseEnPlace,
} from "../fiches/mise-en-place";
import type { ModeleFiche } from "../modele-fiche";
import type { PageSurMesure } from "./types";

// Manrope 800 (ExtraBold) : la maquette est en 800 serré. Famille à part (la famille « Manrope » commune n'a que
// 400/500/700) ; sans le fichier, repli sur le gras 700.
const FICHIER_800 = join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf");
let famille800: string = F.sans;
try {
  if (existsSync(FICHIER_800)) {
    Font.register({ family: "Manrope800", src: FICHIER_800 });
    famille800 = "Manrope800";
  }
} catch {
  famille800 = F.sans;
}
const XB = (): { fontFamily: string; fontWeight?: "bold" } =>
  famille800 === F.sans ? { fontFamily: F.sans, fontWeight: GRAS } : { fontFamily: famille800 };

/**
 * Les coupes de ligne de la maquette (Chrome), texte par texte : react-pdf coupe les mots avec un trait d'union et
 * ne casse pas aux mêmes endroits. Chaque texte retrouve ici ses lignes ; recollées par une espace, elles redonnent
 * exactement le texte (verrouillé par les tests).
 */
export const COUPES_S07: Readonly<Record<string, readonly string[]>> = {
  "Des assistants qui prennent en charge des tâches répétitives.": [
    "Des assistants qui prennent",
    "en charge des tâches",
    "répétitives.",
  ],
  "Un assistant sur votre site, jour et nuit, sans refaire le site.": [
    "Un assistant sur votre site,",
    "jour et nuit, sans refaire",
    "le site.",
  ],
  "L’IA reliée aux outils que vous utilisez déjà.": [
    "L’IA reliée aux outils que vous",
    "utilisez déjà.",
  ],
  "Lecture, tri et rédaction de vos documents courants.": [
    "Lecture, tri et rédaction de",
    "vos documents courants.",
  ],
  "Vos logiciels reliés entre eux, sans ressaisie.": [
    "Vos logiciels reliés entre eux,",
    "sans ressaisie.",
  ],
  "Des automatisations simples, sans développement lourd.": [
    "Des automatisations simples,",
    "sans développement lourd.",
  ],
  "Un cas d’usage prioritaire": ["Un cas d’usage", "prioritaire"],
  "Plusieurs cas, équipes formées": ["Plusieurs cas, équipes", "formées"],
  "Déploiement transverse": ["Déploiement", "transverse"],
  "Plusieurs services": ["Plusieurs", "services"],
  "Grand programme": ["Grand", "programme"],
  "Nous choisissons un cas d’usage prioritaire avec vous.": [
    "Nous choisissons un cas",
    "d’usage prioritaire avec",
    "vous.",
  ],
  "Nous réalisons un pilote, que vous testez en conditions réelles.": [
    "Nous réalisons un pilote,",
    "que vous testez en",
    "conditions réelles.",
  ],
  "Nous étendons ce qui fonctionne, puis nous en assurons la maintenance.": [
    "Nous étendons ce qui",
    "fonctionne, puis nous en",
    "assurons la",
    "maintenance.",
  ],
};
/**
 * Un texte coupé à la main : une ligne = un `Text`, empilés dans une boîte. Un « \n » dans un seul `Text` faisait
 * tomber le saut de ligne sur Helvetica, police NON incorporée au PDF (refusée par certains imprimeurs).
 */
type StyleTexte = NonNullable<TextProps["style"]>;
type StyleBoite = NonNullable<ViewProps["style"]>;
function Lignes({ texte, style, boite }: { texte: string; style: StyleTexte; boite?: StyleBoite }) {
  return (
    <View {...(boite ? { style: boite } : {})}>
      {(COUPES_S07[texte] ?? [texte]).map((l, i) => (
        <Text key={i} style={style}>
          {txt(l)}
        </Text>
      ))}
    </View>
  );
}

const X = 12; // marge latérale de la maquette (mm)
const LARGEUR = L - 2 * X; // 186
const HERO = 51.3;
const SB_HAUT = HERO;
const SB_BAS = 146;
// Fraunces italique de la maquette : cut « display » (opsz 144) plus étroit que le fichier embarqué ; on réduit
// le corps et on serre légèrement pour retrouver la même emprise.
const ECHELLE_ITALIQUE = 0.88;
const ENCRE = C.encre;
const OR = C.safran;

/** Un cadre absolu, en mm depuis le bord fini (le fond perdu est ajouté ici). */
function Cadre({
  fp,
  x,
  y,
  w,
  h,
  rot,
  enfants,
}: {
  fp: number;
  x: number;
  y: number;
  w: number;
  h?: number;
  rot?: number | undefined;
  enfants: ReactNode;
}) {
  return (
    <View
      style={{
        position: "absolute",
        left: mm(x + fp),
        top: mm(y + fp),
        width: mm(w),
        ...(h === undefined ? {} : { height: mm(h) }),
        ...(rot === undefined ? {} : { transform: `rotate(${rot}deg)` }),
      }}
    >
      {enfants}
    </View>
  );
}

/** Léger relief sous un rectangle arrondi : l'ombre portée de la maquette, en couches très douces. */
function Relief({
  w,
  h,
  r,
  dy,
  flou,
  spread,
  couleur,
  opacite,
}: {
  w: number;
  h: number;
  r: number;
  dy: number;
  flou: number;
  spread: number;
  couleur: string;
  opacite: number;
}) {
  const n = 5;
  const marge = flou + Math.abs(spread) + 1;
  const W = mm(w + 2 * marge);
  const HH = mm(h + 2 * marge + dy);
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: -mm(marge), top: -mm(marge), width: W, height: HH }}
    >
      {Array.from({ length: n }, (_, k) => {
        const g = spread + flou * ((k + 1) / n) - flou / 2;
        return (
          <Rect
            key={k}
            x={mm(marge - g)}
            y={mm(marge + dy - g)}
            width={mm(w + 2 * g)}
            height={mm(h + 2 * g)}
            rx={mm(Math.min(r + g, (h + 2 * g) / 2))}
            fill={couleur}
            fillOpacity={opacite / n}
          />
        );
      })}
    </Svg>
  );
}

/** Titre de bloc : gras 800 serré, accent en Fraunces italique 1,05 em. */
function H2({
  avant,
  accent,
  apres = "",
  couleur,
  couleurTexte = C.texte,
}: {
  avant: string;
  accent: string;
  apres?: string;
  couleur: string;
  couleurTexte?: string;
}) {
  return (
    <Text
      style={{
        ...XB(),
        fontSize: 17,
        lineHeight: 1.05,
        letterSpacing: -0.51,
        color: couleurTexte,
      }}
    >
      {txt(avant)}
      <Text
        style={{
          fontFamily: F.serif,
          fontStyle: "italic",
          fontWeight: "normal",
          fontSize: 17.85 * ECHELLE_ITALIQUE,
          letterSpacing: -0.55,
          color: couleur,
        }}
      >
        {txt(accent)}
      </Text>
      {apres ? txt(apres) : ""}
    </Text>
  );
}

function Hero({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(HERO + fp);
  const px = (x: number) => mm(x + fp);
  const py = (y: number) => mm(y + fp);
  const centre = { x: 105, y: HERO / 2 };
  const a = (160 * Math.PI) / 180;
  const dir = { x: Math.sin(a), y: -Math.cos(a) };
  const demi = (Math.abs(L * dir.x) + Math.abs(HERO * dir.y)) / 2;
  const hero = ficheMiseEnPlace().hero;
  return (
    <View style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient
            id="s07fond"
            gradientUnits="userSpaceOnUse"
            x1={px(centre.x - demi * dir.x)}
            y1={py(centre.y - demi * dir.y)}
            x2={px(centre.x + demi * dir.x)}
            y2={py(centre.y + demi * dir.y)}
          >
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <RadialGradient id="s07coinG" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.8} />
            <Stop offset="0.7" stopColor={C.brique} stopOpacity={0} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id="s07coinD" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.95} />
            <Stop offset="0.7" stopColor={C.brique} stopOpacity={0} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <ClipPath id="s07clipHero">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#s07fond)" />
        <Ellipse
          cx={px(0)}
          cy={py(HERO * 1.1)}
          rx={mm(90)}
          ry={mm(60)}
          fill="url(#s07coinG)"
          clipPath="url(#s07clipHero)"
        />
        <Ellipse
          cx={px(L)}
          cy={py(-HERO * 0.1)}
          rx={mm(90)}
          ry={mm(60)}
          fill="url(#s07coinD)"
          clipPath="url(#s07clipHero)"
        />
        <Circle
          cx={px(194)}
          cy={py(10)}
          r={mm(37.5)}
          fill="none"
          stroke={OR}
          strokeOpacity={0.38}
          strokeWidth={mm(5)}
          clipPath="url(#s07clipHero)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
      </Svg>
      <Cadre fp={fp} x={X} y={5} w={80} enfants={<Logo hauteur={14} />} />
      <Cadre
        fp={fp}
        x={X}
        y={19}
        w={150}
        enfants={
          <Text
            style={{
              ...XB(),
              fontSize: 38,
              lineHeight: 1.02,
              letterSpacing: -1.71,
              color: C.ivoireClair,
            }}
          >
            {txt(hero.avant)}
            <Text
              style={{
                fontFamily: F.serif,
                fontStyle: "italic",
                fontWeight: "normal",
                fontSize: 38 * ECHELLE_ITALIQUE,
                letterSpacing: -1.3,
                color: C.miel,
              }}
            >
              {txt(hero.accent)}
            </Text>
          </Text>
        }
      />
      <Souligne fp={fp} />
      <Cadre
        fp={fp}
        x={X}
        y={36.7}
        w={120}
        enfants={
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 13,
              lineHeight: 1.4,
              color: C.ivoireClair,
            }}
          >
            {txt(hero.chapo)}
          </Text>
        }
      />
      <Cachet fp={fp} />
    </View>
  );
}

/** Le trait dessiné à la main sous « au travail » (le trait de la maquette, étiré sur la largeur du mot). */
function Souligne({ fp }: { fp: number }) {
  const x = 74.2;
  const w = 49;
  const y = 33.4;
  const h = 3.2;
  const W = mm(w);
  const HH = mm(h);
  const sx = W / 100;
  const sy = HH / 12;
  return (
    <View
      style={{
        position: "absolute",
        left: mm(x + fp),
        top: mm(y + fp),
        width: W,
        height: HH,
      }}
    >
      <Svg viewBox={`0 0 ${W} ${HH}`} style={{ width: W, height: HH }}>
        <Path
          d={`M ${2 * sx} ${9 * sy} C ${25 * sx} ${2 * sy}, ${62 * sx} ${1 * sy}, ${98 * sx} ${6 * sy}`}
          fill="none"
          stroke={C.braise}
          strokeWidth={mm(1.05)}
          strokeLinecap="round"
        />
      </Svg>
    </View>
  );
}

/** Le cachet « Pilote d'abord » : disque safran incliné de 11 degrés, double filet à l'intérieur. */
function Cachet({ fp }: { fp: number }) {
  const d = 33;
  return (
    <View
      style={{
        position: "absolute",
        left: mm(L - 11 - d + fp),
        top: mm(10 + fp),
        width: mm(d),
        height: mm(d),
        transform: "rotate(-11deg)",
      }}
    >
      <Relief w={d} h={d} r={d / 2} dy={3} flou={6} spread={-2} couleur="#000000" opacite={0.5} />
      <Svg
        viewBox={`0 0 ${mm(d)} ${mm(d)}`}
        style={{ position: "absolute", left: 0, top: 0, width: mm(d), height: mm(d) }}
      >
        <Circle cx={mm(d / 2)} cy={mm(d / 2)} r={mm(d / 2)} fill={OR} />
        <Circle
          cx={mm(d / 2)}
          cy={mm(d / 2)}
          r={mm(d / 2 - 1.25)}
          fill="none"
          stroke={ENCRE}
          strokeOpacity={0.55}
          strokeWidth={mm(0.5)}
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: mm(d),
          height: mm(d),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{ ...XB(), fontSize: 24, lineHeight: 0.95, letterSpacing: -0.5, color: ENCRE }}
        >
          {txt(CACHET_S07.grand)}
        </Text>
        <Text
          style={{ ...XB(), fontSize: 10.5, lineHeight: 1.05, color: ENCRE, marginTop: mm(1.2) }}
        >
          {txt(CACHET_S07.petit)}
        </Text>
      </View>
    </View>
  );
}

/** La bande safran en biais (haut et bas) des six tuiles, avec son disque braise en haut à droite. */
function FondTuiles({ fp }: { fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(SB_BAS - SB_HAUT);
  const b = mm(3);
  const pts = `0,0 ${W},${b} ${W},${HH} 0,${HH - b}`;
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: mm(SB_HAUT + fp), width: W, height: HH }}
    >
      <Defs>
        <ClipPath id="s07clipSb">
          <Polygon points={pts} />
        </ClipPath>
      </Defs>
      <Polygon points={pts} fill={OR} />
      <Circle
        cx={mm(L + 2 - 22 + fp)}
        cy={mm(8)}
        r={mm(22)}
        fill={C.braise}
        fillOpacity={0.9}
        clipPath="url(#s07clipSb)"
      />
    </Svg>
  );
}

const COL = (LARGEUR - 2 * 3.5) / 3;
const TUILES: readonly {
  fond: (m: ModeleFiche) => string;
  texte: string;
  disque: string;
  lettre: string;
}[] = [
  { fond: () => C.brique, texte: C.papier, disque: OR, lettre: ENCRE },
  { fond: (m) => douce(m), texte: ENCRE, disque: C.mocha, lettre: C.miel },
  { fond: () => C.miel, texte: C.texte, disque: C.mocha, lettre: C.miel },
  { fond: () => C.mocha, texte: C.ivoireClair, disque: OR, lettre: ENCRE },
  { fond: (m) => douce(m), texte: C.texte, disque: C.mocha, lettre: C.miel },
  { fond: () => C.miel, texte: C.texte, disque: C.mocha, lettre: C.miel },
];
/** Les deux tuiles claires prennent la carte douce de la personne ; neutre : blanc, comme la maquette. */
const douce = (m: ModeleFiche): string => (m.cle === "neutre" ? C.papier : m.couleurs.carteDouce);

const RANGEES = [
  { y: 64.6, h: 39.4 },
  { y: 107.5, h: 34.3 },
] as const;

function Tuiles({ m, fp }: { m: ModeleFiche; fp: number }) {
  const cartes = ficheMiseEnPlace().cartes;
  return (
    <>
      {cartes.map((c, i) => {
        const col = i % 3;
        const r = RANGEES[Math.floor(i / 3)] ?? RANGEES[0];
        const t = TUILES[i] ?? TUILES[0]!;
        const x = X + col * (COL + 3.5);
        return (
          <Cadre
            key={c.numero}
            fp={fp}
            x={x}
            y={r.y}
            w={COL}
            h={r.h}
            rot={i === 1 ? -0.8 : undefined}
            enfants={
              <>
                <Relief
                  w={COL}
                  h={r.h}
                  r={5}
                  dy={3}
                  flou={5}
                  spread={-2}
                  couleur={ENCRE}
                  opacite={0.42}
                />
                <View
                  style={{
                    width: mm(COL),
                    height: mm(r.h),
                    borderRadius: mm(5),
                    backgroundColor: t.fond(m),
                    paddingTop: mm(3.5),
                    paddingHorizontal: mm(4.2),
                  }}
                >
                  <View
                    style={{
                      width: mm(9),
                      height: mm(9),
                      borderRadius: 99,
                      backgroundColor: t.disque,
                      alignItems: "center",
                      justifyContent: "center",
                      marginBottom: mm(1.5),
                    }}
                  >
                    <Text style={{ ...XB(), fontSize: 11, color: t.lettre }}>{txt(c.numero)}</Text>
                  </View>
                  <Text
                    style={{
                      ...XB(),
                      fontSize: 13,
                      lineHeight: 1.1,
                      letterSpacing: -0.26,
                      color: t.texte,
                      marginBottom: mm(1.2),
                    }}
                  >
                    {txt(c.titre)}
                  </Text>
                  <Lignes
                    texte={c.texte}
                    boite={{ width: mm(COL - 4.2) }}
                    style={{ fontFamily: F.sans, fontSize: 10.5, lineHeight: 1.4, color: t.texte }}
                  />
                </View>
              </>
            }
          />
        );
      })}
    </>
  );
}

const BANDE = { y: 156.6, h: 24.6 } as const;

function Formats({ m, fp }: { m: ModeleFiche; fp: number }) {
  const col = (LARGEUR - 8 - 3 * 4) / 4;
  return (
    <>
      <Cadre
        fp={fp}
        x={X}
        y={148}
        w={LARGEUR}
        enfants={
          <H2
            avant={TITRE_FORMATS_S07.avant}
            accent={TITRE_FORMATS_S07.accent}
            apres={TITRE_FORMATS_S07.apres}
            couleur={m.couleurs.accent}
          />
        }
      />
      <Cadre
        fp={fp}
        x={X}
        y={BANDE.y}
        w={LARGEUR}
        h={BANDE.h}
        rot={0.6}
        enfants={
          <>
            <Relief
              w={LARGEUR}
              h={BANDE.h}
              r={5}
              dy={3}
              flou={6}
              spread={-3}
              couleur={C.brique}
              opacite={0.55}
            />
            <Svg
              viewBox={`0 0 ${mm(LARGEUR)} ${mm(BANDE.h)}`}
              style={{
                position: "absolute",
                left: 0,
                top: 0,
                width: mm(LARGEUR),
                height: mm(BANDE.h),
              }}
            >
              <Defs>
                <ClipPath id="s07clipBande">
                  <Rect x={0} y={0} width={mm(LARGEUR)} height={mm(BANDE.h)} rx={mm(5)} />
                </ClipPath>
              </Defs>
              <Rect
                x={0}
                y={0}
                width={mm(LARGEUR)}
                height={mm(BANDE.h)}
                rx={mm(5)}
                fill={C.brique}
              />
              <Circle
                cx={mm(LARGEUR + 6 - 8)}
                cy={mm(BANDE.h + 6 - 8)}
                r={mm(8)}
                fill={OR}
                fillOpacity={0.95}
                clipPath="url(#s07clipBande)"
              />
            </Svg>
            <View
              style={{
                position: "absolute",
                left: mm(4),
                top: mm(4.8),
                width: mm(LARGEUR - 8),
                flexDirection: "row",
                gap: mm(4),
              }}
            >
              {FORMATS_S07.map((f) => (
                <View key={f.format} style={{ width: mm(col), alignItems: "center" }}>
                  <Lignes
                    texte={f.format}
                    boite={{ width: mm(col + 8) }}
                    style={{
                      ...XB(),
                      fontSize: 16,
                      lineHeight: 0.95,
                      letterSpacing: -0.8,
                      color: C.miel,
                      textAlign: "center",
                    }}
                  />
                  <Lignes
                    texte={f.texte}
                    boite={{ width: mm(col + 8), marginTop: mm(1.3) }}
                    style={{
                      fontFamily: F.sans,
                      fontWeight: GRAS,
                      letterSpacing: -0.1,
                      fontSize: 11,
                      lineHeight: 1.4,
                      color: C.papier,
                      textAlign: "center",
                    }}
                  />
                </View>
              ))}
            </View>
          </>
        }
      />
    </>
  );
}

const ETAPES = { y: 183.6, h: 40.6 } as const;

function Etapes({ m, fp }: { m: ModeleFiche; fp: number }) {
  const col = (LARGEUR - 6) / 3;
  const wFond = L + 2 * fp + 6;
  return (
    <Cadre
      fp={fp}
      x={-fp - 3}
      y={ETAPES.y}
      w={wFond}
      h={ETAPES.h}
      rot={-0.4}
      enfants={
        <>
          <View
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: mm(wFond),
              height: mm(ETAPES.h),
              backgroundColor: C.peche,
            }}
          />
          <View
            style={{ position: "absolute", left: mm(fp + 3 + X), top: mm(2.6), width: mm(LARGEUR) }}
          >
            <H2
              avant={TITRE_ETAPES_S07.avant}
              accent={TITRE_ETAPES_S07.accent}
              couleur={m.couleurs.accent}
            />
          </View>
          <View
            style={{
              position: "absolute",
              left: mm(fp + 3 + X),
              top: mm(11.2),
              width: mm(LARGEUR),
              height: mm(27),
              flexDirection: "row",
              gap: mm(3),
            }}
          >
            {ETAPES_S07.map((t, i) => (
              <View key={i} style={{ width: mm(col), height: mm(27) }}>
                <Relief
                  w={col}
                  h={27}
                  r={4}
                  dy={2.5}
                  flou={4}
                  spread={-2}
                  couleur={C.brique}
                  opacite={0.5}
                />
                <View
                  style={{
                    width: mm(col),
                    height: mm(27),
                    borderRadius: mm(4),
                    backgroundColor: C.papier,
                    borderWidth: mm(0.4),
                    borderColor: C.miel,
                    padding: mm(2.6),
                    flexDirection: "row",
                    gap: mm(2.5),
                  }}
                >
                  <View
                    style={{
                      width: mm(8),
                      height: mm(8),
                      borderRadius: 99,
                      backgroundColor: C.mocha,
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <Text style={{ ...XB(), fontSize: 11, color: C.miel }}>{String(i + 1)}</Text>
                  </View>
                  <Lignes
                    texte={t}
                    boite={{ flex: 1 }}
                    style={{ fontFamily: F.sans, fontSize: 10.5, lineHeight: 1.4, color: C.texte }}
                  />
                </View>
              </View>
            ))}
          </View>
        </>
      }
    />
  );
}

function Devis({ fp }: { fp: number }) {
  const w = 29.4;
  const h = 8.7;
  return (
    <Cadre
      fp={fp}
      x={X}
      y={226.8}
      w={w}
      h={h}
      rot={-2}
      enfants={
        <>
          <Relief
            w={w}
            h={h}
            r={h / 2}
            dy={2}
            flou={3}
            spread={-1.5}
            couleur={ENCRE}
            opacite={0.4}
          />
          <View
            style={{
              width: mm(w),
              height: mm(h),
              borderRadius: 99,
              backgroundColor: OR,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ ...XB(), fontSize: 12, color: ENCRE }}>{txt(PASTILLE_S07)}</Text>
          </View>
        </>
      }
    />
  );
}

const HAUTEUR_CONTACT_S07 = 44;
const HAUTEUR_PIED_S07 = 16;

/** Pastille ronde (couleur de la personne) et son icône : plus petite que celle des autres fiches (nom long). */
function Pastille({ couleur, icone }: { couleur: string; icone: keyof typeof ICONES }) {
  return (
    <View
      style={{
        width: mm(5.6),
        height: mm(5.6),
        borderRadius: 99,
        backgroundColor: couleur,
        marginRight: mm(2),
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg viewBox="0 0 24 24" style={{ width: mm(3.1), height: mm(3.1) }}>
        <Path d={ICONES[icone]} fill={C.encre} fillRule="evenodd" />
      </Svg>
    </View>
  );
}

/**
 * Le contact de la maquette : « Votre contact » (accent de la personne), nom, téléphone et e-mail (sur une ligne
 * quand ils tiennent, sinon l'un sous l'autre), mention, et le QR à droite. Hauteur fixe : un nom très long et un
 * e-mail sur deux lignes y tiennent sans toucher au pied.
 */
function ContactS07({ m, fp }: { m: ModeleFiche; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(HAUTEUR_CONTACT_S07);
  if (m.sansApporteur)
    return (
      <ContactAxion
        fp={fp}
        marge={X}
        hauteur={HAUTEUR_CONTACT_S07}
        fond={C.mocha}
        disque={{ couleur: C.brique, opacite: 0.75 }}
        idClip="s07clipContactAxion"
      />
    );
  const cote = geometrieQr(m.urlQr).cote;
  const largeurTexte = L - 2 * X - cote - 6;
  const unSeulRang = Boolean(m.telephone) && m.email.lignes.length === 1;
  const rangs = m.telephone && !unSeulRang ? 2 : 1;
  const lignesEmail = m.email.lignes.length;
  const hauteurContenu =
    6.3 +
    0.8 +
    m.nomLignes.length * 5.8 +
    1 +
    (rangs === 2 ? 5.6 + 0.8 : 0) +
    Math.max(5.6, lignesEmail * (m.email.taille * 0.4)) +
    1 +
    4.6;
  const haut = Math.max(2.6, Math.min(8, (HAUTEUR_CONTACT_S07 - hauteurContenu) / 2));
  const ligne = { fontFamily: F.sans, fontWeight: GRAS, fontSize: 11.5, color: C.papier } as const;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="s07clipContact">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={C.mocha} />
        <Circle
          cx={mm(191 + fp)}
          cy={mm(11)}
          r={mm(35)}
          fill={C.brique}
          fillOpacity={0.75}
          clipPath="url(#s07clipContact)"
        />
        <Circle
          cx={mm(143.8 + fp)}
          cy={HH - mm(6)}
          r={mm(20.75)}
          fill="none"
          stroke="#f2c867"
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#s07clipContact)"
        />
      </Svg>
      <View
        style={{ position: "absolute", left: mm(X + fp), top: mm(haut), width: mm(largeurTexte) }}
      >
        <Text
          style={{ ...XB(), fontSize: 17, lineHeight: 1.05, letterSpacing: -0.51, color: C.papier }}
        >
          {"Votre "}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              fontSize: 17.85 * ECHELLE_ITALIQUE,
              letterSpacing: -0.55,
              color: m.couleurs.contactTitre,
            }}
          >
            contact
          </Text>
        </Text>
        <View style={{ marginTop: mm(0.8) }}>
          {m.nomLignes.map((l, i) => (
            <Text key={i} style={{ ...XB(), fontSize: 15, lineHeight: 1.1, color: C.papier }}>
              {txt(l)}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: mm(1) }}>
          {unSeulRang ? (
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <Pastille couleur={m.couleurs.pastille} icone="tel" />
              <Text style={{ ...ligne, marginRight: mm(7) }}>{txt(m.telephone)}</Text>
              <Pastille couleur={m.couleurs.pastille} icone="mail" />
              <Text style={ligne}>{txt(m.email.lignes[0])}</Text>
            </View>
          ) : (
            <>
              {m.telephone ? (
                <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(0.8) }}>
                  <Pastille couleur={m.couleurs.pastille} icone="tel" />
                  <Text style={ligne}>{txt(m.telephone)}</Text>
                </View>
              ) : null}
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <Pastille couleur={m.couleurs.pastille} icone="mail" />
                <View>
                  {m.email.lignes.map((l, i) => (
                    <Text key={i} style={{ ...ligne, fontSize: m.email.taille }}>
                      {txt(l)}
                    </Text>
                  ))}
                </View>
              </View>
            </>
          )}
        </View>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            lineHeight: 1.2,
            color: C.papier,
            marginTop: mm(1),
          }}
        >
          {txt(m.mention)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(L - X - cote + fp + 3),
          top: mm(3.2),
          width: mm(cote),
          alignItems: "center",
        }}
      >
        <View style={{ position: "relative" }}>
          <View
            style={{
              position: "absolute",
              left: -mm(1.5),
              top: -mm(1.5),
              width: mm(cote + 3),
              height: mm(cote + 3),
              borderRadius: mm(5.5),
              backgroundColor: C.papier,
              opacity: 0.35,
            }}
          />
          <View style={{ borderRadius: mm(4), overflow: "hidden" }}>
            <CodeQr url={m.urlQr} />
          </View>
        </View>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 9,
            lineHeight: 1.15,
            color: C.papier,
            marginTop: mm(1),
            textAlign: "center",
          }}
        >
          {txt(m.libelleQr)}
        </Text>
      </View>
    </View>
  );
}

function Page({ m, fp }: { m: ModeleFiche; fp: number }) {
  const t = themeMaquette(m);
  const cote = fp + H - HAUTEUR_PIED_S07 - HAUTEUR_CONTACT_S07;
  return (
    <View
      style={{
        width: mm(L + 2 * fp),
        height: mm(H + 2 * fp),
        backgroundColor: C.ivoire,
      }}
    >
      <Hero m={m} fp={fp} />
      <FondTuiles fp={fp} />
      <Cadre
        fp={fp}
        x={X}
        y={SB_HAUT + 4.4}
        w={LARGEUR}
        enfants={
          <H2
            avant={TITRE_TUILES_S07.avant}
            accent={TITRE_TUILES_S07.accent}
            couleur={C.briqueFoncee}
          />
        }
      />
      <Tuiles m={m} fp={fp} />
      <Formats m={m} fp={fp} />
      <Etapes m={m} fp={fp} />
      <Devis fp={fp} />
      <View style={{ position: "absolute", left: 0, top: mm(cote) }}>
        <ContactS07 m={m} fp={fp} />
      </View>
      <View style={{ position: "absolute", left: 0, top: mm(cote + HAUTEUR_CONTACT_S07) }}>
        <Pied t={t} fp={fp} hauteur={HAUTEUR_PIED_S07} sansApporteur={m.sansApporteur} />
      </View>
    </View>
  );
}

export const PAGE: PageSurMesure | undefined = Page;
