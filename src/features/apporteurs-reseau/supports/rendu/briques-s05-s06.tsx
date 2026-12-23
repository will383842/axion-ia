// Briques communes aux fiches S05 (formation) et S06 (audit), dessinées d'après leurs maquettes HTML
// (`S05-formation.html`, `S06-audit.html`) : hero sombre avec cachet rond, bande safran en biais qui porte les
// cartes, deux encadrés de pastilles, frise en trois étapes, bande de chiffres brique. Le contact et le pied sont
// ceux du gabarit (`Contact`, `Pied`) : ils portent la palette de la personne et le QR.
// Les cotes (mm) sont celles des feuilles de style des maquettes ; la page fait L + 2·fp de large.

import {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  Font,
  LinearGradient,
  Path,
  Polygon,
  Rect,
  Stop,
  Svg,
  Text as TextPdf,
  View,
} from "@react-pdf/renderer";
import type { ComponentProps } from "react";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import type { PageFicheDonnees, SegmentTitre, TitreAccent } from "../fiches/formation";
import {
  C,
  CodeQr,
  F,
  H,
  L,
  Logo,
  Pastille,
  Pied,
  geometrieQr,
  mm,
  themeMaquette,
  type Theme,
  ContactAxion,
} from "../fiche-pdf-primitives";
import type { ModeleFiche } from "../modele-fiche";

/**
 * Manrope 800 : la maquette tient ses titres en ExtraBold. Le gabarit n'enregistre que le 700 ; le 800 s'ajoute
 * à la famille (additif, une seule fois). Si le fichier manque, le renderer retombe sur le 700 le plus proche.
 */
let extraGrasEnregistre = false;
function enregistrerExtraGras(): void {
  if (extraGrasEnregistre) return;
  extraGrasEnregistre = true;
  try {
    const src = join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf");
    if (existsSync(src)) Font.register({ family: F.sans, fonts: [{ src, fontWeight: 800 }] });
  } catch {
    /* le 700 fait l'affaire */
  }
}
enregistrerExtraGras();

/** Jamais de césure : un mot ne se coupe pas (la maquette passe le mot entier à la ligne). */
const sansCesure = (mot: string): string[] => [mot];
export function Text(props: ComponentProps<typeof TextPdf>) {
  return <TextPdf hyphenationCallback={sansCesure} {...props} />;
}

export const XG = 800 as const;
/** Les pastilles et libellés gras de la maquette (700) : le « bold » du gabarit. */
export const BG = "bold" as const;
/** Largeur utile (mm) entre les marges latérales de 12 mm de la maquette. */
export const MG = 12;
export const LU = L - 2 * MG;
/** Interligne du corps de texte de la maquette (1,4). */
const IL = 1.4;
const PT = 72 / 25.4;
const enMm = (pt: number): number => pt / PT;

/**
 * Le mot d'accent : la maquette le tient en Fraunces italique à l'axe optique 144 (« display », étroit) ; la police
 * embarquée est la statique, plus large : on la resserre pour retrouver la même longueur de mot.
 */
const ACCENT_K = 1.0;
const ACCENT_LS = -0.06;

/** Un titre de bloc (15 pt, 800, serré) avec son mot d'accent en Fraunces italique. */
export function Titre2({
  t,
  accent,
  couleur = C.encre,
  taille = 15,
}: {
  t: TitreAccent;
  accent: string;
  couleur?: string;
  taille?: number;
}) {
  return (
    <View style={{ position: "relative", top: mm(-0.45) }}>
      <Text
        style={{
          fontFamily: F.sans,
          fontWeight: XG,
          fontSize: taille,
          lineHeight: 1.05,
          letterSpacing: -0.03 * taille,
          color: couleur,
        }}
      >
        {txt(t.avant)}
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontWeight: "normal",
            fontSize: taille * ACCENT_K,
            letterSpacing: ACCENT_LS * taille,
            color: accent,
          }}
        >
          {txt(t.accent)}
        </Text>
        {t.apres ? txt(t.apres) : ""}
      </Text>
    </View>
  );
}

/** Le fond de la page entière : ivoire uni (les deux feuilles de la maquette le ramènent à `#faf8f3`). */
export function FondPage({ fp }: { fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(H + 2 * fp);
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
    >
      <Rect x={0} y={0} width={W} height={HH} fill={C.ivoire} />
    </Svg>
  );
}

/** Le cachet rond safran, incliné de -11° : le chiffre (24 pt) et sa précision (10,5 pt), filet sombre intérieur. */
export function Cachet({ grand, petit, fp }: { grand: string; petit: string; fp: number }) {
  const D = 33;
  const R = mm(D / 2);
  return (
    <View
      style={{
        position: "absolute",
        left: mm(fp + L - 11 - D),
        top: mm(fp + 12),
        width: mm(D),
        height: mm(D),
        transform: "rotate(-11deg)",
      }}
    >
      <Svg
        viewBox={`0 0 ${mm(D)} ${mm(D)}`}
        style={{ position: "absolute", left: 0, top: 0, width: mm(D), height: mm(D) }}
      >
        <Circle cx={R} cy={R} r={R} fill={C.safran} />
        <Circle
          cx={R}
          cy={R}
          r={R - mm(1.25)}
          fill="none"
          stroke={C.encre}
          strokeOpacity={0.55}
          strokeWidth={mm(0.5)}
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: mm(D),
          height: mm(D),
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: XG,
            fontSize: 24,
            lineHeight: 0.95,
            letterSpacing: -0.035 * 24,
            color: C.encre,
            textAlign: "center",
          }}
        >
          {txt(grand)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: XG,
            fontSize: 10.5,
            lineHeight: 1.05,
            color: C.encre,
            textAlign: "center",
            marginTop: mm(1.2),
          }}
        >
          {txt(petit)}
        </Text>
      </View>
    </View>
  );
}

/**
 * Une lueur douce : l'opacité décroît du centre (`alpha`) à 0 au bord, comme le dégradé radial de la maquette.
 * Dessinée en couches d'ellipses concentriques (le dégradé radial translucide du PDF laisse un bord dur).
 */
function Lueur({
  cx,
  cy,
  rx,
  ry,
  alpha,
  couleur,
  clip,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  alpha: number;
  couleur: string;
  clip: string;
}) {
  const n = 18;
  const couches = [];
  let avant = 0;
  for (let k = 1; k <= n; k++) {
    const cible = alpha * (k / n);
    const a = 1 - (1 - cible) / (1 - avant);
    avant = cible;
    const f = 1 - (k - 1) / n;
    couches.push(
      <Ellipse
        key={k}
        cx={cx}
        cy={cy}
        rx={rx * f}
        ry={ry * f}
        fill={couleur}
        fillOpacity={a}
        clipPath={clip}
      />,
    );
  }
  return <>{couches}</>;
}

/** Le trait ondulé braise sous le mot d'accent du titre (SVG 100 × 12 étiré, comme la maquette). */
function Ondule({ w }: { w: number }) {
  return (
    <Svg viewBox="0 0 100 12" preserveAspectRatio="none" style={{ width: mm(w), height: mm(3) }}>
      <Path
        d="M2 9 C 25 2, 62 1, 98 6"
        fill="none"
        stroke={C.braise}
        strokeWidth={3.4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Le hero : fond sombre (dégradé, deux lueurs brique, grand disque braise en haut à droite), logo, titre, accroche,
 * cachet rond. `soulign` : où poser le trait ondulé (ligne du titre, décalage et largeur du mot d'accent, en mm).
 */
export function HeroMaquette({
  m,
  fp,
  hauteur,
  taille,
  lignes,
  chapo,
  cachet,
  soulign,
  decalage,
  pas,
}: {
  m: ModeleFiche;
  fp: number;
  hauteur: number;
  taille: number;
  lignes: SegmentTitre[][];
  chapo: string;
  cachet: { grand: string; petit: string };
  soulign: { ligne: number; x: number; w: number; dy: number };
  /** Décalage vertical du titre (mm) et pas d'une ligne à l'autre (pt) : la maquette a une 2e ligne plus haute (Fraunces). */
  decalage: number;
  pas: number;
}) {
  const W = mm(L + 2 * fp);
  const HH = mm(hauteur + fp);
  const d = mm(fp);
  const lh = pas / taille;
  const ls = -0.045 * taille;
  const ligneH = enMm(pas);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="h5fond" x1="0" y1="0" x2="0.36" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <ClipPath id="h5clip">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#h5fond)" />
        <Lueur
          cx={0}
          cy={d + mm(hauteur * 1.1)}
          rx={mm(63)}
          ry={mm(42)}
          alpha={0.8}
          couleur={C.brique}
          clip="url(#h5clip)"
        />
        <Lueur
          cx={W}
          cy={d - mm(hauteur * 0.1)}
          rx={mm(63)}
          ry={mm(42)}
          alpha={0.95}
          couleur={C.brique}
          clip="url(#h5clip)"
        />
        <Circle
          cx={d + mm(L + 22 - 45)}
          cy={d + mm(-30 + 45)}
          r={mm(45)}
          fill={C.braise}
          fillOpacity={0.9}
          clipPath="url(#h5clip)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
      </Svg>
      <View style={{ position: "absolute", left: mm(MG + fp), top: mm(7 + fp) }}>
        <Logo hauteur={14} />
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(MG + fp),
          top: mm(7 + 14 + 3 + fp + decalage),
          width: mm(150),
        }}
      >
        {/* Une ligne = un `Text` : un « \n » dans un seul `Text` sortait en Helvetica, police non incorporée. */}
        {lignes.map((ligne, i) => (
          <Text
            key={i}
            style={{
              fontFamily: F.sans,
              fontWeight: XG,
              fontSize: taille,
              lineHeight: lh,
              letterSpacing: ls,
              color: C.ivoireClair,
            }}
          >
            {ligne.map((s, j) =>
              s.accent ? (
                <Text
                  key={j}
                  style={{
                    fontFamily: F.serif,
                    fontStyle: "italic",
                    fontWeight: "normal",
                    letterSpacing: -0.06 * taille,
                    color: C.miel,
                  }}
                >
                  {txt(s.texte)}
                </Text>
              ) : (
                txt(s.texte)
              ),
            )}
          </Text>
        ))}
        <View
          style={{
            position: "absolute",
            left: mm(soulign.x - 0.02 * soulign.w),
            top: mm((soulign.ligne + 1) * ligneH - 1 + soulign.dy),
          }}
        >
          <Ondule w={soulign.w * 1.04} />
        </View>
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(MG + fp),
          top: mm(7 + 14 + 3 + fp + lignes.length * enMm(taille * 1.02) + 2.35),
          width: mm(150),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: BG,
            fontSize: 13,
            lineHeight: IL,
            color: C.ivoireClair,
          }}
        >
          {txt(chapo)}
        </Text>
      </View>
      <Cachet grand={cachet.grand} petit={cachet.petit} fp={fp} />
    </View>
  );
}

/** Marge de pagination entre deux sections du corps (3 mm dans la maquette). */
export const ECART = 3;

/** La bande safran en biais (haut et bas, 3 mm), pleine largeur, disque braise en haut à droite. */
export function BandeSafran({
  fp,
  hauteur,
  padHaut,
  padBas,
  children,
}: {
  fp: number;
  hauteur: number;
  padHaut: number;
  padBas: number;
  children: ReactNode;
}) {
  const W = mm(L + 2 * fp);
  const HH = mm(hauteur);
  const b = mm(3);
  const pts = `0,0 ${W},${b} ${W},${HH} 0,${HH - b}`;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="clipSafran">
            <Polygon points={pts} />
          </ClipPath>
        </Defs>
        <Polygon points={pts} fill={C.safran} />
        <Circle
          cx={mm(fp + L + 12 - 21)}
          cy={mm(-14 + 21)}
          r={mm(21)}
          fill={C.braise}
          fillOpacity={0.9}
          clipPath="url(#clipSafran)"
        />
      </Svg>
      <View
        style={{
          paddingTop: mm(padHaut),
          paddingBottom: mm(padBas),
          paddingHorizontal: mm(MG + fp),
        }}
      >
        {children}
      </View>
    </View>
  );
}

export interface StyleCarte {
  fond: string;
  texte: string;
  icoFond: string;
  icoTexte: string;
}

/** Une carte : pastille numérotée, titre 14 pt 800, texte 10,5 pt. `hauteur` fixe (la grille les étire). */
export function Carte({
  n,
  titre,
  texte,
  st,
  largeur,
  hauteur,
}: {
  n: string;
  titre: string;
  texte: string;
  st: StyleCarte;
  largeur: number;
  hauteur: number;
}) {
  return (
    <View
      style={{
        width: mm(largeur),
        height: mm(hauteur),
        borderRadius: mm(5),
        backgroundColor: st.fond,
        paddingVertical: mm(3.5),
        paddingHorizontal: mm(4),
      }}
    >
      <View
        style={{
          width: mm(9),
          height: mm(9),
          borderRadius: 99,
          backgroundColor: st.icoFond,
          alignItems: "center",
          justifyContent: "center",
          marginBottom: mm(1.1),
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: XG, fontSize: 11, color: st.icoTexte }}>
          {n}
        </Text>
      </View>
      <Text
        style={{
          fontFamily: F.sans,
          fontWeight: XG,
          fontSize: 14,
          lineHeight: 1.1,
          letterSpacing: -0.02 * 14,
          color: st.texte,
          marginBottom: mm(1.9),
        }}
      >
        {txt(titre)}
      </Text>
      {/* 2,2 mm de moins que la case : la césure des mots de la maquette (navigateur) tombe aux mêmes endroits */}
      <Text
        style={{
          fontFamily: F.sans,
          fontSize: 10.5,
          lineHeight: IL,
          color: st.texte,
          paddingRight: mm(2.2),
        }}
      >
        {txt(texte)}
      </Text>
    </View>
  );
}

/** Hauteur (mm) d'une carte de `lignes` lignes de texte : paddings, pastille, titre, texte. */
export function hauteurCarte(lignes: number): number {
  return 7 + 9 + 1.5 + enMm(14 * 1.1) + 1.2 + lignes * enMm(10.5 * IL);
}

/** Les quatre jeux de couleurs des cartes (v2 de la maquette) ; `douce` = la carte qui prend la couleur de la personne. */
export function stylesCartes(m: ModeleFiche): StyleCarte[] {
  const douce = m.cle === "neutre" ? C.miel : m.couleurs.carteDouce;
  return [
    { fond: C.papier, texte: C.texte, icoFond: C.mocha, icoTexte: C.miel },
    { fond: C.mocha, texte: C.ivoireClair, icoFond: C.safran, icoTexte: C.encre },
    { fond: douce, texte: C.encre, icoFond: C.mocha, icoTexte: C.miel },
    { fond: C.papier, texte: C.texte, icoFond: C.mocha, icoTexte: C.miel },
  ];
}

/** Une rangée de pastilles qui passent à la ligne ; `fonds` s'applique en 1-2-3 comme les `nth-child` de la maquette. */
export function Pastilles({ liste, fonds }: { liste: string[]; fonds: [string, string, string] }) {
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        gap: mm(1.6),
        position: "relative",
        top: mm(0.55),
      }}
    >
      {liste.map((p, i) => {
        const rang = i + 1;
        const fond = rang % 3 === 0 ? fonds[2] : rang % 2 === 0 ? fonds[1] : fonds[0];
        const rot = rang % 3 === 0 ? -0.5 : rang % 2 === 0 ? 1 : -1;
        return (
          <View
            key={i}
            style={{
              backgroundColor: fond,
              borderRadius: 99,
              paddingVertical: mm(0.9),
              paddingHorizontal: mm(3),
              transform: `rotate(${rot}deg)`,
            }}
          >
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: BG,
                fontSize: 10.5,
                lineHeight: IL,
                color: C.encre,
              }}
            >
              {txt(p)}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Les deux encadrés côte à côte : le premier blanc cerné de brique, le second miel. Même hauteur. */
export function DeuxBoites({
  donnees,
  m,
  hauteur,
}: {
  donnees: PageFicheDonnees["encadres"];
  m: ModeleFiche;
  hauteur: number;
}) {
  const larg = (LU - 4) / 2;
  const [a, b] = donnees;
  const boite = {
    width: mm(larg),
    height: mm(hauteur),
    borderRadius: mm(5),
    paddingVertical: mm(3.5),
    paddingHorizontal: mm(4),
  } as const;
  return (
    <View style={{ flexDirection: "row", gap: mm(4), paddingHorizontal: mm(MG) }}>
      <View
        style={{
          ...boite,
          backgroundColor: C.papier,
          borderWidth: mm(0.8),
          borderColor: C.brique,
          borderStyle: "solid",
        }}
      >
        <View style={{ marginBottom: mm(2) }}>
          <Titre2 t={a.titre} accent={m.couleurs.accent} />
        </View>
        <Pastilles liste={a.pastilles} fonds={[C.safran, C.miel, C.corail]} />
      </View>
      <View style={{ ...boite, backgroundColor: C.miel }}>
        <View style={{ marginBottom: mm(2) }}>
          <Titre2 t={b.titre} accent={m.couleurs.accent} />
        </View>
        <Pastilles liste={b.pastilles} fonds={[C.papier, C.safran, C.corail]} />
      </View>
    </View>
  );
}

/** « Comment ça se passe » : le titre, puis trois étapes (pastille brique numérotée + texte). */
export function Comment({ donnees, m }: { donnees: PageFicheDonnees; m: ModeleFiche }) {
  const larg = (LU - 6) / 3;
  return (
    <View style={{ paddingHorizontal: mm(MG) }}>
      <View style={{ marginBottom: mm(2.5) }}>
        <Titre2 t={donnees.etapesTitre} accent={m.couleurs.accent} />
      </View>
      <View style={{ flexDirection: "row", gap: mm(3) }}>
        {donnees.etapes.map((e, i) => (
          <View
            key={i}
            style={{
              width: mm(larg),
              flexDirection: "row",
              gap: mm(2.5),
              alignItems: "flex-start",
            }}
          >
            <View
              style={{
                width: mm(8),
                height: mm(8),
                borderRadius: 99,
                backgroundColor: C.brique,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ fontFamily: F.sans, fontWeight: XG, fontSize: 11, color: C.papier }}>
                {String(i + 1)}
              </Text>
            </View>
            <Text
              style={{
                width: mm(larg - 10.5),
                fontFamily: F.sans,
                fontSize: 10.5,
                lineHeight: IL,
                color: C.texte,
              }}
            >
              {txt(e)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** La bande brique arrondie (7 mm), inclinée de 0,6°, avec un disque safran en bas à droite. */
export function BandeBrique({
  hauteur,
  pad,
  children,
}: {
  hauteur: number;
  pad: [number, number];
  children: ReactNode;
}) {
  const w = mm(LU);
  const h = mm(hauteur);
  return (
    <View style={{ marginHorizontal: mm(MG), width: w, height: h, transform: "rotate(0.6deg)" }}>
      <Svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}
      >
        <Defs>
          <ClipPath id="clipBrique">
            <Rect x={0} y={0} width={w} height={h} rx={mm(7)} ry={mm(7)} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={w} height={h} rx={mm(7)} ry={mm(7)} fill={C.brique} />
        <Circle
          cx={w + mm(8 - 12)}
          cy={h + mm(13 - 12)}
          r={mm(12)}
          fill={C.safran}
          fillOpacity={0.95}
          clipPath="url(#clipBrique)"
        />
      </Svg>
      <View
        style={{
          paddingTop: mm(pad[0] + 0.4),
          paddingBottom: mm(pad[0]),
          paddingHorizontal: mm(pad[1]),
          flexDirection: "row",
          gap: mm(4),
        }}
      >
        {children}
      </View>
    </View>
  );
}

/** Une case de la bande brique : le chiffre (27 ou 20 pt), sa précision (12 pt), puis le libellé (10,5 pt). */
export function CaseChiffre({
  grand,
  petit,
  libelle,
  taille = 27,
  couleur = C.miel,
  largeur,
}: {
  grand: string;
  petit?: string | undefined;
  libelle: string;
  taille?: number;
  couleur?: string;
  largeur: number;
}) {
  return (
    <View style={{ width: mm(largeur), alignItems: "center" }}>
      <Text
        style={{
          textAlign: "center",
          fontSize: taille,
          lineHeight: 0.95,
          marginTop: mm((-2.4 * taille) / 27),
          marginBottom: mm((2.4 * taille) / 27),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: XG,
            fontSize: taille,
            letterSpacing: -0.05 * taille,
            color: couleur,
          }}
        >
          {txt(grand)}
        </Text>
        {petit ? (
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: BG,
              fontSize: 12,
              letterSpacing: 0,
              color: C.miel,
            }}
          >
            {txt(petit)}
          </Text>
        ) : null}
      </Text>
      <Text
        style={{
          fontFamily: F.sans,
          fontWeight: BG,
          fontSize: 10.5,
          lineHeight: IL,
          color: C.papier,
          textAlign: "center",
        }}
      >
        {txt(libelle)}
      </Text>
    </View>
  );
}

/** Le thème contact / pied commun des maquettes (contact mocha, pied brique), hauteur du contact ajustable. */
export function themeContact(m: ModeleFiche, hauteurContact: number): Theme {
  return { ...themeMaquette(m), hauteurContact };
}

/** Nom ou e-mail sur deux lignes : le bloc contact resserre ses interlignes et la page ses écarts. */
export const estSerre = (m: ModeleFiche): boolean =>
  m.nomLignes.length > 1 || m.email.lignes.length > 1;

/**
 * Le bloc contact de la maquette : fond mocha, disque brique, anneau miel ; « Votre contact » (accent en Fraunces
 * italique, couleur de la personne), nom, téléphone et e-mail avec leurs pastilles, mention, QR sur blanc.
 * Nom ou e-mail long (deux lignes) : interlignes resserrés pour que tout tienne dans la même hauteur.
 */
export function ContactMaquette({
  m,
  t,
  fp,
  hauteur,
  tailleTitre,
  tailleNom,
  anneau = false,
}: {
  m: ModeleFiche;
  t: Theme;
  fp: number;
  hauteur: number;
  tailleTitre: number;
  /** Corps du nom : [une ligne, nom long en deux lignes]. */
  tailleNom: [number, number];
  anneau?: boolean;
}) {
  if (m.sansApporteur)
    return (
      <ContactAxion
        fp={fp}
        hauteur={hauteur}
        fond={t.contactFond}
        disque={t.contactDisque}
        idClip="clipContactMAxion"
      />
    );
  const W = mm(L + 2 * fp);
  const HH = mm(hauteur);
  const cote = geometrieQr(m.urlQr).cote;
  const serre = estSerre(m);
  const titre = serre ? 13 : tailleTitre;
  const colQr = 46;
  const ligne = { fontFamily: F.sans, fontWeight: BG, color: C.papier } as const;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="clipContactM">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={t.contactFond} />
        <Circle
          cx={W - mm(19) - mm(fp)}
          cy={mm(11)}
          r={mm(35)}
          fill={t.contactDisque.couleur}
          fillOpacity={t.contactDisque.opacite}
          clipPath="url(#clipContactM)"
        />
        <Circle
          cx={W * 0.62 + mm(22)}
          cy={HH - mm(6)}
          r={mm(21)}
          fill="none"
          stroke={C.miel}
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#clipContactM)"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(MG + fp),
          top: mm(serre ? 2.8 : 4),
          width: mm(L - 2 * MG - colQr - 4),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: XG,
            fontSize: titre,
            lineHeight: 1.05,
            letterSpacing: -0.03 * titre,
            color: m.couleurs.contactTitre,
          }}
        >
          Votre{" "}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              fontSize: titre * ACCENT_K,
              letterSpacing: ACCENT_LS * titre,
              color: m.couleurs.contactTitre,
            }}
          >
            contact
          </Text>
        </Text>
        <View style={{ marginTop: mm(serre ? 0.5 : 1.2) }}>
          {m.nomLignes.map((l, i) => (
            <Text
              key={i}
              style={{
                ...ligne,
                fontWeight: XG,
                fontSize: m.tailleNom >= 20 ? tailleNom[0] : tailleNom[1],
                lineHeight: 1.1,
              }}
            >
              {txt(l)}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: mm(serre ? 1 : 2) }}>
          {m.telephone ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: mm(serre ? 0.6 : 1.2),
              }}
            >
              <Pastille pastille={m.couleurs.pastille} icone="tel" />
              <Text style={{ ...ligne, fontSize: 12 }}>{txt(m.telephone)}</Text>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pastille pastille={m.couleurs.pastille} icone="mail" />
            <View>
              {m.email.lignes.map((l, i) => (
                <Text key={i} style={{ ...ligne, fontSize: m.email.taille }}>
                  {txt(l)}
                </Text>
              ))}
            </View>
          </View>
        </View>
        {/* Fond foncé : 9 pt gras au moins. */}
        <Text style={{ ...ligne, fontSize: 9, marginTop: mm(serre ? 1 : 1.6) }}>
          {txt(m.mention)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(MG + fp - 7),
          top: mm(serre ? 3.2 : 3.4),
          width: mm(colQr),
          alignItems: "center",
        }}
      >
        <View
          style={{
            width: mm(cote + 1.8),
            height: mm(cote + 1.8),
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Svg
            viewBox={`0 0 ${mm(cote + 1.8)} ${mm(cote + 1.8)}`}
            style={{
              position: "absolute",
              left: 0,
              top: 0,
              width: mm(cote + 1.8),
              height: mm(cote + 1.8),
            }}
          >
            {anneau ? (
              <Rect
                x={0}
                y={0}
                width={mm(cote + 1.8)}
                height={mm(cote + 1.8)}
                rx={mm(4.5)}
                ry={mm(4.5)}
                fill={C.papier}
                fillOpacity={0.35}
              />
            ) : null}
            <Rect
              x={anneau ? mm(0.9) : 0}
              y={anneau ? mm(0.9) : 0}
              width={mm(anneau ? cote : cote + 1.8)}
              height={mm(anneau ? cote : cote + 1.8)}
              rx={mm(3)}
              ry={mm(3)}
              fill="#ffffff"
            />
          </Svg>
          <CodeQr url={m.urlQr} />
        </View>
        <Text
          style={{
            ...ligne,
            fontSize: 9,
            marginTop: mm(1),
            textAlign: "center",
            color: C.papier,
          }}
        >
          {txt(m.libelleQr)}
        </Text>
      </View>
    </View>
  );
}

/**
 * La page entière : fond, hero, corps (fourni), contact, pied. Le corps remplit l'espace restant ; le contact
 * et le pied gardent la hauteur du gabarit.
 */
export function PageMaquette({
  m,
  fp,
  fond,
  hero,
  corps,
  hauteurContact,
  hauteurPied,
  tailleTitreContact,
  tailleNomContact,
  anneauQr = false,
}: {
  m: ModeleFiche;
  fp: number;
  fond: ReactNode;
  hero: ReactNode;
  corps: ReactNode;
  /** Hauteur du bloc contact : [une ligne de nom et d'e-mail, nom ou e-mail long sur deux lignes]. */
  hauteurContact: [number, number];
  hauteurPied: number;
  tailleTitreContact: number;
  tailleNomContact: [number, number];
  anneauQr?: boolean;
}) {
  const serre = estSerre(m);
  const hc = serre ? hauteurContact[1] : hauteurContact[0];
  const t = themeContact(m, hc);
  return (
    <View style={{ width: mm(L + 2 * fp), height: mm(H + 2 * fp), backgroundColor: C.ivoire }}>
      {fond}
      {hero}
      <View style={{ flex: 1 }}>{corps}</View>
      <ContactMaquette
        m={m}
        t={t}
        fp={fp}
        hauteur={hc}
        tailleTitre={tailleTitreContact}
        tailleNom={tailleNomContact}
        anneau={anneauQr}
      />
      <Pied t={t} fp={fp} hauteur={hauteurPied} sansApporteur={m.sansApporteur} />
    </View>
  );
}
