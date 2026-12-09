// Les FICHES de support remises à un client, en vrai PDF : UN gabarit pour toutes (hero sombre + logo, bande
// safran en biais avec cartes, blocs prix/garantie, bande contact mocha + QR, pied). Module SERVEUR, appelé
// seulement par la route `supports/fiche/[cle]/pdf` ; il ne lit ni la base ni le dossier : tout vient du
// `ModeleFiche` (pur). Reproduit les maquettes S02 / S03 validées par Will.
// Qualité d'impression : tout est VECTORIEL (polices incorporées, logo en chemins, QR en rectangles). A4
// 595,28 × 841,89 pt, UNE page. Limite connue : react-pdf sort du RVB ; la conversion en CMJN est faite par
// l'imprimeur.

import {
  ClipPath,
  Circle,
  Defs,
  Document,
  LinearGradient,
  Page,
  Path,
  Polygon,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import QRCode from "qrcode";

import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";

import { lireLogo } from "../carte-visite-logo";
import { IDENTITE_FICHE as C, type ModeleFiche } from "./modele-fiche";
import type { BlocFiche, CarteFiche } from "./types";

const PT = 72 / 25.4;
const mm = (v: number): number => v * PT;

/** A4, en points. */
export const TAILLE_FICHE: [number, number] = [595.28, 841.89];
const L = 210; // mm
const H = 297; // mm
const MARGE = 14; // mm
const F = { serif: "Fraunces", sans: "Manrope" } as const;
/** Zone de silence du QR (modules) et côté (mm) : module ≥ 0,4 mm, silence ≥ 4 modules. */
const CALME = 4;
const COTE_QR = 26;
const HAUTEUR_HERO = 90; // mm

/** Mise en forme propre à chaque fiche (la structure est la même). */
interface Theme {
  contactFond: string;
  contactDisque: { couleur: string; opacite: number };
  pied: string;
  tailleMention: number;
  tailleLibelleQr: number;
  carteStyle: "etapes" | "tuiles";
  /** Fond et texte du bloc « mise en avant ». */
  miseEnAvant: {
    fond: string;
    texte: string;
    grand: string;
    accent: string;
    disque: string | null;
  };
  /** La vedette de S02 est sur brique, avec un disque safran. */
  hauteurHero: number;
}

function theme(m: ModeleFiche): Theme {
  if (m.textes.carteStyle === "tuiles") {
    return {
      contactFond: C.brique,
      contactDisque: { couleur: "#e5a419", opacite: 0.55 },
      pied: C.encre,
      tailleMention: 10.5,
      tailleLibelleQr: 10.5,
      carteStyle: "tuiles",
      miseEnAvant: {
        fond: C.miel,
        texte: C.encre,
        grand: C.briqueFoncee,
        accent: C.briqueFoncee,
        disque: null,
      },
      hauteurHero: HAUTEUR_HERO,
    };
  }
  return {
    contactFond: C.mocha,
    contactDisque: { couleur: C.brique, opacite: 0.8 },
    pied: C.brique,
    tailleMention: 8,
    tailleLibelleQr: 9,
    carteStyle: "etapes",
    miseEnAvant: {
      fond: C.brique,
      texte: C.papier,
      grand: C.miel,
      accent: C.miel,
      disque: C.safran,
    },
    hauteurHero: HAUTEUR_HERO,
  };
}

function Logo({ hauteur }: { hauteur: number }) {
  const logo = lireLogo("couleur");
  if (!logo) return null;
  const [x, y, w, h] = logo.viewBox;
  return (
    <Svg
      viewBox={`${x} ${y} ${w} ${h}`}
      style={{ width: mm(hauteur) * (w / h), height: mm(hauteur) }}
    >
      {logo.chemins.map((c, i) => (
        <Path key={i} d={c.d} fill={c.fill} fillRule="evenodd" />
      ))}
    </Svg>
  );
}

/** QR vectoriel sur pastille blanche : modules fusionnés par plages d'une ligne, silence de 4 modules, correction M. */
function CodeQr({ url }: { url: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const total = n + 2 * CALME;
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let debut = -1;
    for (let x = 0; x <= n; x++) {
      const noir = x < n && qr.modules.get(x, y) === 1;
      if (noir && debut < 0) debut = x;
      if (!noir && debut >= 0) {
        rects.push({ x: debut + CALME, y: y + CALME, w: x - debut });
        debut = -1;
      }
    }
  }
  return (
    <Svg viewBox={`0 0 ${total} ${total}`} style={{ width: mm(COTE_QR), height: mm(COTE_QR) }}>
      <Rect x={0} y={0} width={total} height={total} rx={1.6} fill="#ffffff" />
      {rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={C.encre} />
      ))}
    </Svg>
  );
}

function Hero({ m, t }: { m: ModeleFiche; t: Theme }) {
  const h = t.hauteurHero;
  const W = mm(L);
  const HH = mm(h);
  const { hero } = m.textes;
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="hero" x1="0" y1="0" x2="0.35" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <RadialGradient id="coin1" cx="0.5" cy="0.5" r="0.5">
            <Stop offset="0" stopColor={C.brique} stopOpacity={0.9} />
            <Stop offset="1" stopColor={C.brique} stopOpacity={0} />
          </RadialGradient>
          <ClipPath id="clipHero">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#hero)" />
        <Circle
          cx={W - mm(20)}
          cy={mm(10)}
          r={mm(75)}
          fill="url(#coin1)"
          clipPath="url(#clipHero)"
        />
        <Circle
          cx={mm(5)}
          cy={HH - mm(5)}
          r={mm(70)}
          fill="url(#coin1)"
          clipPath="url(#clipHero)"
        />
        <Circle
          cx={W + mm(-22 + 46) - mm(46)}
          cy={mm(20)}
          r={mm(44)}
          fill="none"
          stroke="#f2c867"
          strokeOpacity={0.55}
          strokeWidth={mm(3)}
          clipPath="url(#clipHero)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
      </Svg>
      <View style={{ position: "absolute", left: mm(MARGE), top: mm(7) }}>
        <Logo hauteur={14} />
      </View>
      <View style={{ position: "absolute", left: mm(MARGE), top: mm(26), width: mm(140) }}>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 40,
            lineHeight: 1.02,
            color: C.ivoireClair,
          }}
        >
          {txt(hero.avant)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              color: C.miel,
              textDecoration: "underline",
              textDecorationColor: C.braise,
            }}
          >
            {txt(hero.accent)}
          </Text>
          {hero.apres ? txt(hero.apres) : ""}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 13,
            lineHeight: 1.25,
            color: C.ivoireClair,
            marginTop: mm(4),
            width: mm(125),
          }}
        >
          {txt(hero.chapo)}
        </Text>
        <View style={{ flexDirection: "row", marginTop: mm(4), gap: mm(2.5) }}>
          {hero.pastilles.map((p, i) => (
            <View
              key={i}
              style={{
                backgroundColor: [C.safran, C.miel, C.mandarine][i % 3] ?? C.safran,
                borderRadius: 99,
                paddingVertical: mm(1.4),
                paddingHorizontal: mm(5),
                transform: `rotate(${[-1.5, 1, -0.5][i % 3]}deg)`,
              }}
            >
              <Text
                style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 12, color: C.encre }}
              >
                {txt(p)}
              </Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}

function Arche({ texte }: { texte: string }) {
  const w = mm(42);
  const h = mm(58);
  const r = w / 2;
  return (
    <View
      style={{
        position: "absolute",
        left: mm(L - 12 - 42),
        top: mm(HAUTEUR_HERO + 9 - 58),
        width: w,
        height: h,
      }}
    >
      <Svg
        viewBox={`0 0 ${w} ${h}`}
        style={{ position: "absolute", left: 0, top: 0, width: w, height: h }}
      >
        <Defs>
          <LinearGradient id="arche" x1="0.2" y1="0" x2="0.5" y2="1">
            <Stop offset="0" stopColor={C.corail} />
            <Stop offset="1" stopColor={C.brique} />
          </LinearGradient>
        </Defs>
        <Path
          d={`M 0 ${h} L 0 ${r} A ${r} ${r} 0 0 1 ${w} ${r} L ${w} ${h} Z`}
          fill="url(#arche)"
          stroke={C.ivoireClair}
          strokeWidth={mm(1)}
        />
      </Svg>
      <Text
        style={{
          fontFamily: F.serif,
          fontStyle: "italic",
          fontSize: 56,
          color: C.encre,
          textAlign: "center",
          marginTop: mm(7),
        }}
      >
        {txt(texte)}
      </Text>
    </View>
  );
}

/** Fond d'une bande pleine largeur : safran, haut et bas en biais, disque braise en haut à droite. */
function FondBande({ hauteur }: { hauteur: number }) {
  const W = mm(L);
  const HH = mm(hauteur);
  const b = mm(3);
  const pts = `0,0 ${W},${b} ${W},${HH} 0,${HH - b}`;
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
    >
      <Defs>
        <ClipPath id="clipBande">
          <Polygon points={pts} />
        </ClipPath>
      </Defs>
      <Polygon points={pts} fill={C.safran} />
      <Circle
        cx={W + mm(12) - mm(23)}
        cy={mm(-14) + mm(23)}
        r={mm(23)}
        fill={C.braise}
        fillOpacity={0.9}
        clipPath="url(#clipBande)"
      />
    </Svg>
  );
}

function Disque({ n, fond, texte }: { n: string; fond: string; texte: string }) {
  return (
    <View
      style={{
        width: mm(10),
        height: mm(10),
        borderRadius: 99,
        backgroundColor: fond,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 14, color: texte }}>
        {n}
      </Text>
    </View>
  );
}

function Etapes({ m }: { m: ModeleFiche }) {
  const fonds = [m.couleurs.carteDouce, C.mocha, C.miel];
  const hauteur = 50;
  return (
    <View style={{ height: mm(hauteur), width: mm(L) }}>
      <FondBande hauteur={hauteur} />
      <View
        style={{
          flexDirection: "row",
          gap: mm(5),
          paddingHorizontal: mm(MARGE),
          paddingTop: mm(7),
        }}
      >
        {m.textes.cartes.map((c: CarteFiche, i: number) => {
          const sombre = i === 1;
          return (
            <View
              key={c.numero}
              style={{
                flex: 1,
                height: mm(36),
                borderRadius: mm(6),
                backgroundColor: fonds[i] ?? C.miel,
                paddingVertical: mm(5),
                paddingHorizontal: mm(4.5),
              }}
            >
              <Disque
                n={c.numero}
                fond={sombre ? C.safran : C.encre}
                texte={sombre ? C.encre : C.miel}
              />
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: "bold",
                  fontSize: 15,
                  marginTop: mm(2.5),
                  color: sombre ? C.ivoireClair : C.texte,
                }}
              >
                {txt(c.titre)}
              </Text>
              <Text
                style={{
                  fontFamily: F.sans,
                  fontSize: 11.5,
                  lineHeight: 1.3,
                  marginTop: mm(1),
                  color: sombre ? C.ivoireClair : C.texte,
                }}
              >
                {txt(c.texte)}
              </Text>
            </View>
          );
        })}
      </View>
    </View>
  );
}

function Tuiles({ m }: { m: ModeleFiche }) {
  const douce = m.cle === "neutre" ? C.papier : m.couleurs.carteDouce;
  const fonds = [douce, C.mocha, C.miel, douce];
  const hauteur = 68;
  return (
    <View style={{ height: mm(hauteur), width: mm(L) }}>
      <FondBande hauteur={hauteur} />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: mm(4),
          paddingHorizontal: mm(MARGE),
          paddingTop: mm(7),
        }}
      >
        {m.textes.cartes.map((c, i) => {
          const sombre = i === 1;
          return (
            <View
              key={c.numero}
              style={{
                width: mm((L - 2 * MARGE - 4) / 2),
                height: mm(25),
                borderRadius: mm(6),
                backgroundColor: fonds[i] ?? C.miel,
                paddingVertical: mm(4),
                paddingHorizontal: mm(5),
                flexDirection: "row",
                gap: mm(3.5),
              }}
            >
              <Disque
                n={c.numero}
                fond={sombre ? C.safran : C.encre}
                texte={sombre ? C.encre : C.miel}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontFamily: F.sans,
                    fontWeight: "bold",
                    fontSize: 15,
                    color: sombre ? C.ivoireClair : C.texte,
                  }}
                >
                  {txt(c.titre)}
                </Text>
                <Text
                  style={{
                    fontFamily: F.sans,
                    fontSize: 11.5,
                    lineHeight: 1.25,
                    color: sombre ? C.ivoireClair : C.texte,
                  }}
                >
                  {txt(c.texte)}
                </Text>
                {c.pastille ? (
                  <View
                    style={{
                      alignSelf: "flex-start",
                      marginTop: mm(1.5),
                      backgroundColor: sombre ? C.safran : C.encre,
                      borderRadius: 99,
                      paddingVertical: mm(0.4),
                      paddingHorizontal: mm(3),
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: F.sans,
                        fontWeight: "bold",
                        fontSize: 10.5,
                        color: sombre ? C.encre : C.ivoireClair,
                      }}
                    >
                      {txt(c.pastille)}
                    </Text>
                  </View>
                ) : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Rectangle arrondi avec disque décoratif coupé (clip), pour vedette et mise en avant. */
function FondArrondi({
  largeur,
  hauteur,
  fond,
  disque,
}: {
  largeur: number;
  hauteur: number;
  fond: string;
  disque: string | null;
}) {
  const W = mm(largeur);
  const HH = mm(hauteur);
  return (
    <Svg
      viewBox={`0 0 ${W} ${HH}`}
      style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
    >
      <Defs>
        <ClipPath id="clipArrondi">
          <Rect x={0} y={0} width={W} height={HH} rx={mm(7)} />
        </ClipPath>
      </Defs>
      <Rect x={0} y={0} width={W} height={HH} rx={mm(7)} fill={fond} />
      {disque ? (
        <Circle
          cx={W - mm(10) + mm(10)}
          cy={HH + mm(2)}
          r={mm(21)}
          fill={disque}
          clipPath="url(#clipArrondi)"
        />
      ) : null}
    </Svg>
  );
}

const LARGEUR_BLOC = L - 2 * MARGE;

function Vedette({ b, m }: { b: Extract<BlocFiche, { type: "vedette" }>; m: ModeleFiche }) {
  void m;
  const hauteur = 30;
  return (
    <View
      style={{
        width: mm(LARGEUR_BLOC),
        height: mm(hauteur),
        marginLeft: mm(MARGE),
        transform: "rotate(0.6deg)",
      }}
    >
      <FondArrondi largeur={LARGEUR_BLOC} hauteur={hauteur} fond={C.brique} disque={C.safran} />
      <View style={{ position: "absolute", left: mm(7), top: mm(5), width: mm(112) }}>
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 17, color: C.papier }}>
          {txt(b.titre)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              color: C.miel,
            }}
          >
            {txt(b.accent)}
          </Text>
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontSize: 11,
            lineHeight: 1.3,
            color: C.papier,
            marginTop: mm(1.5),
          }}
        >
          {txt(b.texte)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(7),
          top: mm(5.5),
          backgroundColor: C.encre,
          borderRadius: mm(5),
          paddingVertical: mm(3),
          paddingHorizontal: mm(5),
          alignItems: "center",
          transform: "rotate(2deg)",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 23, color: C.miel }}>
          {txt(b.prix)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 10.5,
            color: C.ivoireClair,
            marginTop: mm(1),
          }}
        >
          {txt(b.prixSous)}
        </Text>
      </View>
    </View>
  );
}

function Garantie({ b, m }: { b: Extract<BlocFiche, { type: "garantie" }>; m: ModeleFiche }) {
  return (
    <View
      style={{
        marginHorizontal: mm(MARGE),
        borderWidth: mm(1.2),
        borderColor: C.brique,
        borderRadius: mm(7),
        backgroundColor: C.papier,
        paddingVertical: mm(5.5),
        paddingHorizontal: mm(7),
        transform: "rotate(-0.8deg)",
      }}
    >
      <View
        style={{
          position: "absolute",
          top: -mm(4.8),
          left: mm(6),
          backgroundColor: m.couleurs.accent === C.brique ? C.braise : m.couleurs.accent,
          borderRadius: 99,
          paddingVertical: mm(0.5),
          paddingHorizontal: mm(4),
          transform: "rotate(-2deg)",
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 11.5,
            color: m.couleurs.surAccent,
          }}
        >
          {txt(b.etiquette)}
        </Text>
      </View>
      <Text
        style={{
          fontFamily: F.sans,
          fontWeight: "bold",
          fontSize: 12,
          lineHeight: 1.35,
          color: C.texte,
        }}
      >
        {txt(b.phrase)}
      </Text>
      <Text style={{ fontFamily: F.sans, fontSize: 10.5, color: C.texteDoux, marginTop: mm(2) }}>
        {txt(b.condition)}
      </Text>
    </View>
  );
}

function MiseEnAvant({
  b,
  m,
  t,
}: {
  b: Extract<BlocFiche, { type: "mise-en-avant" }>;
  m: ModeleFiche;
  t: Theme;
}) {
  void m;
  const hauteur = 26;
  const e = t.miseEnAvant;
  return (
    <View
      style={{
        width: mm(LARGEUR_BLOC),
        height: mm(hauteur),
        marginLeft: mm(MARGE),
        transform: "rotate(0.6deg)",
      }}
    >
      <FondArrondi largeur={LARGEUR_BLOC} hauteur={hauteur} fond={e.fond} disque={e.disque} />
      <View
        style={{
          position: "absolute",
          left: mm(8),
          top: 0,
          bottom: 0,
          width: mm(44),
          justifyContent: "center",
          alignItems: "center",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 30, color: e.grand }}>
          {txt(b.grand)}
        </Text>
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 10.5, color: e.texte }}>
          {txt(b.sous)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(58),
          top: 0,
          bottom: 0,
          width: mm(118),
          justifyContent: "center",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 17, color: e.texte }}>
          {txt(b.titre)}
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontWeight: "normal",
              color: e.accent,
            }}
          >
            {txt(b.accent)}
          </Text>
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontSize: 10.5,
            lineHeight: 1.3,
            color: e.texte,
            marginTop: mm(1),
          }}
        >
          {txt(b.texte)}
        </Text>
      </View>
    </View>
  );
}

function Bloc({ b, m, t }: { b: BlocFiche; m: ModeleFiche; t: Theme }) {
  if (b.type === "vedette") return <Vedette b={b} m={m} />;
  if (b.type === "garantie") return <Garantie b={b} m={m} />;
  return <MiseEnAvant b={b} m={m} t={t} />;
}

const ICONES = {
  tel: "M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z",
  mail: "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zm2 .9v.3l7 4.6 7-4.6v-.3zm14 2.7-7 4.6-7-4.6v7.4h14z",
} as const;

/** Pastille ronde de la couleur de la personne, avec une icône vectorielle (téléphone, e-mail). */
function Pastille({ pastille, icone }: { pastille: string; icone: keyof typeof ICONES }) {
  return (
    <View
      style={{
        width: mm(7),
        height: mm(7),
        borderRadius: 99,
        backgroundColor: pastille,
        marginRight: mm(2.5),
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Svg viewBox="0 0 24 24" style={{ width: mm(3.8), height: mm(3.8) }}>
        <Path d={ICONES[icone]} fill={C.encre} fillRule="evenodd" />
      </Svg>
    </View>
  );
}

function Contact({ m, t }: { m: ModeleFiche; t: Theme }) {
  // Sur le fond brique de S02, le titre reste blanc (contraste) ; sur mocha, il prend la couleur de la personne.
  const contactTitre = t.carteStyle === "tuiles" ? C.papier : m.couleurs.contactTitre;
  const W = mm(L);
  const hauteur = 52;
  const HH = mm(hauteur);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <ClipPath id="clipContact">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill={t.contactFond} />
        <Circle
          cx={W + mm(16) - mm(35)}
          cy={-mm(24) + mm(35)}
          r={mm(35)}
          fill={t.contactDisque.couleur}
          fillOpacity={t.contactDisque.opacite}
          clipPath="url(#clipContact)"
        />
        <Circle
          cx={W * 0.62 + mm(22)}
          cy={HH + mm(16) - mm(22)}
          r={mm(21)}
          fill="none"
          stroke="#f2c867"
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#clipContact)"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(MARGE),
          top: mm(5),
          width: mm(L - 2 * MARGE - 36 - 8),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: 15,
            color: contactTitre,
          }}
        >
          Votre contact
        </Text>
        <View style={{ marginTop: mm(1.5) }}>
          {m.nomLignes.map((l, i) => (
            <Text
              key={i}
              style={{
                fontFamily: F.sans,
                fontWeight: "bold",
                fontSize: m.tailleNom,
                color: C.papier,
                lineHeight: 1.1,
              }}
            >
              {txt(l)}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: mm(2.5) }}>
          {m.telephone ? (
            <View style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(1.5) }}>
              <Pastille pastille={m.couleurs.pastille} icone="tel" />
              <Text
                style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 12, color: C.papier }}
              >
                {txt(m.telephone)}
              </Text>
            </View>
          ) : null}
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Pastille pastille={m.couleurs.pastille} icone="mail" />
            <View>
              {m.email.lignes.map((l, i) => (
                <Text
                  key={i}
                  style={{
                    fontFamily: F.sans,
                    fontWeight: "bold",
                    fontSize: m.email.taille,
                    color: C.papier,
                  }}
                >
                  {txt(l)}
                </Text>
              ))}
            </View>
          </View>
        </View>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: t.tailleMention,
            color: C.papier,
            marginTop: mm(2.5),
          }}
        >
          {txt(m.mention)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(MARGE),
          top: mm(7),
          width: mm(COTE_QR + 4),
          alignItems: "center",
        }}
      >
        <CodeQr url={m.urlQr} />
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: "bold",
            fontSize: t.tailleLibelleQr,
            color: contactTitre,
            marginTop: mm(1.5),
            textAlign: "center",
          }}
        >
          {txt(m.libelleQr)}
        </Text>
      </View>
    </View>
  );
}

function Fiche({ m }: { m: ModeleFiche }) {
  const t = theme(m);
  const bande = t.carteStyle === "etapes" ? <Etapes m={m} /> : <Tuiles m={m} />;
  return (
    <View style={{ width: mm(L), height: mm(H), backgroundColor: C.ivoire }}>
      <Hero m={m} t={t} />
      {m.textes.avant.length > 0 ? (
        <View style={{ height: mm(36), justifyContent: "center" }}>
          {m.textes.avant.map((b, i) => (
            <Bloc key={`a${i}`} b={b} m={m} t={t} />
          ))}
        </View>
      ) : null}
      {bande}
      <View style={{ flex: 1, justifyContent: "space-evenly" }}>
        {m.textes.apres.map((b, i) => (
          <Bloc key={`p${i}`} b={b} m={m} t={t} />
        ))}
        {m.textes.mise ? (
          <View
            style={{
              flexDirection: "row",
              justifyContent: "space-between",
              paddingHorizontal: mm(MARGE),
            }}
          >
            <Text
              style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 10.5, color: C.texteDoux }}
            >
              {txt(m.textes.mise.gauche)}
            </Text>
            <Text
              style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 10.5, color: C.texteDoux }}
            >
              {txt(m.textes.mise.droite)}
            </Text>
          </View>
        ) : null}
      </View>
      <Contact m={m} t={t} />
      <View
        style={{
          height: mm(9),
          backgroundColor: t.pied,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: "bold", fontSize: 9, color: C.papier }}>
          Axion-IA.com · AXION IA SAS
        </Text>
      </View>
      <Arche texte={m.textes.hero.arche} />
    </View>
  );
}

export function DocumentFiche({ modele }: { modele: ModeleFiche }) {
  return (
    <Document title={modele.textes.titreDocument} author="Axion-IA.com" creator="Axion-IA.com">
      <Page size={TAILLE_FICHE} style={{ padding: 0 }} wrap={false}>
        <Fiche m={modele} />
      </Page>
    </Document>
  );
}

export async function rendreFichePdf(modele: ModeleFiche): Promise<Buffer> {
  return enBuffer(<DocumentFiche modele={modele} />);
}

/** Nom de fichier neutre : jamais le nom de la personne. */
export function nomFichierFiche(cle: string): string {
  return `fiche-axion-ia-com-${cle}.pdf`;
}

/** Réponse PDF : privée, non indexée, nom de fichier neutre. `dl=1` force l'enregistrement. */
export function reponseFichePdf(octets: Buffer, cle: string, telecharger: boolean): Response {
  return new Response(new Uint8Array(octets), {
    status: 200,
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": enTeteContentDisposition(
        telecharger ? ENREGISTREMENT : CONSULTATION,
        nomFichierFiche(cle),
      ),
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow, noarchive",
      "Referrer-Policy": "same-origin",
    },
  });
}
