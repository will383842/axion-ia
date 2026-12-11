// Briques COMMUNES aux documents que l'apporteur garde pour lui (S11 « Mon aide-mémoire », S17 « Comment je
// suis payé ») : bandeau « Pour vous seul », hero à logo et titre en accent, bande safran en biais à trois
// disques, cartes, pas numérotés, pied d'une ligne. Dessinées d'après leurs maquettes (`S11-aide-memoire.html`,
// `S17-paiement.html`), cote à cote, en millimètres : aucun contact, aucun QR, sortie « bureau » seule (A4 exact).
// Le « relief » des cartes est un liseré décalé et très léger sous la carte (le PDF ne sait pas flouter).

import {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  Font,
  LinearGradient,
  Path,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { existsSync } from "node:fs";
import { join } from "node:path";
import type { ReactNode } from "react";

import { txt } from "@/features/conformite-rgpd/registre-pdf";

import { C, F, FondBande, GRAS, H, L, Logo, MARGE, mm } from "../fiche-pdf-primitives";

/* ───────────────────────── polices ───────────────────────── */

// Manrope ExtraBold (800) : le gabarit n'enregistre que le gras 700 ; les titres de la maquette sont en 800,
// serrés. Famille à part, enregistrée une fois ; sans le fichier, repli sur le gras habituel.
const FICHIER_800 = join(process.cwd(), "public", "fonts", "Manrope-ExtraBold.ttf");
let famille800: string = F.sans;
try {
  if (existsSync(FICHIER_800)) {
    Font.register({ family: "ManropeExtraBold", src: FICHIER_800 });
    famille800 = "ManropeExtraBold";
  }
} catch {
  famille800 = F.sans;
}
/** Style « 800 » : titres, mots forts. Repli : Manrope gras. */
export const XB =
  famille800 === F.sans
    ? ({ fontFamily: F.sans, fontWeight: GRAS } as const)
    : ({ fontFamily: famille800 } as const);
const MOYEN = { fontFamily: F.sans, fontWeight: 500 } as const;

/** Couleurs de la maquette qui ne sont pas dans la palette de la fiche. */
export const COUL = {
  miel: "#ffd27a",
  creme: "#ffe2b0",
  sablePale: "#f2c867",
  note: "#e9dfcf",
} as const;

/* ───────────────────────── gabarit de page ───────────────────────── */

export const H_ALERTE = 10.2;
export const H_HERO = 57.25;
export const H_BANDE = 42;
export const H_PIED = 10.4;
const PAD = 13; // marge latérale de la maquette (--P)

type Course = { t: string; fort: boolean };

/** Découpe « un **mot fort** collé. » en mots ; chaque mot est une suite de morceaux (fort ou non). */
function motsDe(texte: string): Course[][] {
  const mots: Course[][] = [];
  let mot: Course[] = [];
  let fort = false;
  let cur = "";
  const clore = () => {
    if (cur) mot.push({ t: cur, fort });
    cur = "";
  };
  const fin = () => {
    clore();
    if (mot.length) mots.push(mot);
    mot = [];
  };
  const s = txt(texte);
  for (let i = 0; i < s.length; i++) {
    if (s.startsWith("**", i)) {
      clore();
      fort = !fort;
      i++;
    } else if (s[i] === " ") fin();
    else cur += s[i];
  }
  fin();
  return mots;
}

/**
 * Un paragraphe SANS césure : chaque mot est posé à part dans une ligne qui passe à la ligne (le moteur du PDF
 * coupe sinon les mots en syllabes, « presta-tion »). Les passages entre doubles astérisques passent en gras 800.
 * L'espace entre deux mots vaut 0,2 em (celle de Manrope).
 */
export function Riche({
  texte,
  style,
  largeur,
}: {
  texte: string;
  style: Record<string, unknown>;
  largeur?: number;
}) {
  const taille = Number(style.fontSize ?? 10.5);
  const lettre = Number(style.letterSpacing ?? 0);
  return (
    <View
      style={{
        flexDirection: "row",
        flexWrap: "wrap",
        columnGap: 0.2 * taille + lettre,
        // 1 mm de tolérance à droite : le moteur compte quelques centièmes de point de plus que le navigateur.
        marginRight: -mm(1),
        ...(largeur ? { width: mm(largeur) } : {}),
      }}
    >
      {motsDe(texte).map((mot, i) => (
        <Text key={i} style={{ ...MOYEN, ...style }}>
          {mot.map((c, j) =>
            c.fort ? (
              <Text key={j} style={{ fontFamily: F.sans, fontWeight: GRAS }}>
                {c.t}
              </Text>
            ) : (
              c.t
            ),
          )}
        </Text>
      ))}
    </View>
  );
}

/** Le relief d'une carte : un fond sombre décalé et très léger, sous la carte. */
export function Relief({
  rayon,
  bas = 1.4,
  force = 0.16,
  gauche = 0,
  droite = 0,
}: {
  rayon: number | [number, number, number, number];
  bas?: number;
  force?: number;
  gauche?: number;
  droite?: number;
}) {
  const r = Array.isArray(rayon) ? rayon : ([rayon, rayon, rayon, rayon] as const);
  return (
    <>
      <View
        style={{
          position: "absolute",
          left: mm(gauche + 0.4),
          right: mm(droite + 0.4),
          top: mm(bas * 0.7),
          bottom: -mm(bas * 1.5),
          borderTopLeftRadius: mm(r[0]),
          borderTopRightRadius: mm(r[1]),
          borderBottomRightRadius: mm(r[2] + 0.6),
          borderBottomLeftRadius: mm(r[3] + 0.6),
          backgroundColor: C.encre,
          opacity: force * 0.5,
        }}
      />
      <View
        style={{
          position: "absolute",
          left: mm(gauche),
          right: mm(droite),
          top: mm(bas * 0.3),
          bottom: -mm(bas),
          borderTopLeftRadius: mm(r[0]),
          borderTopRightRadius: mm(r[1]),
          borderBottomRightRadius: mm(r[2]),
          borderBottomLeftRadius: mm(r[3]),
          backgroundColor: C.encre,
          opacity: force,
        }}
      />
    </>
  );
}

export function Alerte({ texte }: { texte: string }) {
  return (
    <View
      style={{
        width: mm(L),
        height: mm(H_ALERTE),
        backgroundColor: C.encre,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ ...XB, fontSize: 10.5, color: C.safran }}>{txt(texte)}</Text>
    </View>
  );
}

/** Un halo elliptique qui s'éteint en ligne droite : des ellipses emboîtées, à opacité constante (pas de dégradé). */
function Halo({
  cx,
  cy,
  rx,
  ry,
  couleur,
  alpha,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  couleur: string;
  alpha: number;
}) {
  const n = 36;
  return (
    <>
      {Array.from({ length: n }, (_, k) => {
        const f = 1 - k / n; // du plus grand au plus petit
        const cumul = alpha * ((k + 1) / n);
        const o = 1 - (1 - cumul) / (1 - (alpha * k) / n);
        return (
          <Ellipse
            key={k}
            cx={cx}
            cy={cy}
            rx={rx * f}
            ry={ry * f}
            fill={couleur}
            fillOpacity={o}
            clipPath="url(#amClip)"
          />
        );
      })}
    </>
  );
}

/** Le hero : fond mocha, halos brique et corail, anneau doré, arche safran/brique, logo, titre à accent, chapô. */
export function HeroApporteur({
  titre,
  chapo,
  largeurChapo = 140,
}: {
  titre: { avant: string; accent: string };
  chapo: string;
  largeurChapo?: number | undefined;
}) {
  const W = mm(L);
  const HH = mm(H_HERO);
  const rayonAnneau = mm(39 - 1.75);
  return (
    <View style={{ width: W, height: HH }}>
      <Svg
        viewBox={`0 0 ${W} ${HH}`}
        style={{ position: "absolute", left: 0, top: 0, width: W, height: HH }}
      >
        <Defs>
          <LinearGradient id="amFond" x1="0" y1="0" x2="0.34" y2="1">
            <Stop offset="0" stopColor={C.encre} />
            <Stop offset="1" stopColor={C.mocha} />
          </LinearGradient>
          <ClipPath id="amClip">
            <Rect x={0} y={0} width={W} height={HH} />
          </ClipPath>
        </Defs>
        <Rect x={0} y={0} width={W} height={HH} fill="url(#amFond)" />
        <Halo cx={W} cy={0} rx={mm(125)} ry={mm(84)} couleur={C.brique} alpha={0.9} />
        <Halo cx={0} cy={HH} rx={mm(80)} ry={mm(54)} couleur={C.corail} alpha={0.42} />
        <Circle
          cx={mm(193)}
          cy={mm(13)}
          r={rayonAnneau}
          fill="none"
          stroke={COUL.sablePale}
          strokeOpacity={0.28}
          strokeWidth={mm(3.5)}
          clipPath="url(#amClip)"
        />
        <Path
          d={`M ${mm(168)} ${HH} A ${mm(15)} ${mm(15)} 0 0 1 ${mm(198)} ${HH} Z`}
          fill={C.safran}
          fillOpacity={0.92}
        />
        <Path
          d={`M ${mm(175)} ${HH} A ${mm(8)} ${mm(8)} 0 0 1 ${mm(191)} ${HH} Z`}
          fill={C.brique}
        />
      </Svg>
      <View style={{ position: "absolute", left: mm(PAD), top: mm(9) }}>
        <Logo hauteur={9} />
      </View>
      <View style={{ position: "absolute", left: mm(PAD), top: mm(18.5), flexDirection: "row" }}>
        <Text
          style={{
            ...XB,
            fontSize: 44,
            lineHeight: 1.02,
            letterSpacing: -1.76,
            color: C.ivoireClair,
          }}
        >
          {txt(titre.avant.trimEnd())}
        </Text>
        <View style={{ marginLeft: mm(2.7) }}>
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontSize: 44,
              lineHeight: 1.02,
              letterSpacing: -0.44,
              color: COUL.miel,
              marginTop: mm(0.9),
            }}
          >
            {txt(titre.accent)}
          </Text>
          {/* le coup de pinceau sous l'accent */}
          <Svg
            viewBox="0 0 100 12"
            preserveAspectRatio="none"
            style={{
              position: "absolute",
              left: "-2%",
              width: "104%",
              top: mm(17.1),
              height: mm(3),
            }}
          >
            <Path
              d="M2 9 C 25 2, 62 1, 98 6"
              fill="none"
              stroke={C.braise}
              strokeWidth={3.4}
              strokeLinecap="round"
            />
          </Svg>
        </View>
      </View>
      <View style={{ position: "absolute", left: mm(PAD), top: mm(21 + 15.83 + 2) }}>
        <Riche
          texte={chapo}
          largeur={largeurChapo}
          style={{ ...XB, fontSize: 13, lineHeight: 1.3, color: C.ivoireClair }}
        />
      </View>
    </View>
  );
}

function DisqueGrand({
  n,
  legende,
  fond,
  texte,
  chiffre,
}: {
  n: string;
  legende: string;
  fond: string;
  texte: string;
  chiffre: string;
}) {
  const d = 33.6; // 42 mm mis à l'échelle 0,8 dans la maquette
  return (
    <View style={{ width: mm(42), height: mm(d), alignItems: "center" }}>
      <View style={{ width: mm(d), height: mm(d) }}>
        <Relief rayon={d / 2} bas={1.8} force={0.12} />
        <View
          style={{
            width: mm(d),
            height: mm(d),
            borderRadius: 999,
            backgroundColor: fond,
            alignItems: "center",
            justifyContent: "center",
            paddingHorizontal: mm(2.4),
          }}
        >
          <Text
            style={{
              fontFamily: F.serif,
              fontStyle: "italic",
              fontSize: 19.2,
              color: chiffre,
              lineHeight: 1.15,
            }}
          >
            {n}
          </Text>
          <Text
            style={{
              ...XB,
              fontSize: 9.6,
              lineHeight: 1.15,
              letterSpacing: -0.19,
              color: texte,
              textAlign: "center",
              marginTop: mm(0.8),
            }}
          >
            {txt(legende)}
          </Text>
        </View>
      </View>
    </View>
  );
}

/** La bande safran en biais (haut et bas) et ses trois disques : ivoire, brique, mocha. */
export function BandeDisques({ disques }: { disques: readonly [string, string, string] }) {
  return (
    <View style={{ width: mm(L), height: mm(H_BANDE) }}>
      <FondBande hauteur={H_BANDE} fp={0} />
      <View
        style={{
          position: "absolute",
          left: mm(14),
          right: mm(14),
          top: mm((H_BANDE - 33.6) / 2),
          flexDirection: "row",
          justifyContent: "space-between",
        }}
      >
        <DisqueGrand
          n="1"
          legende={disques[0]}
          fond={C.papier}
          texte={C.encre}
          chiffre={C.brique}
        />
        <DisqueGrand
          n="2"
          legende={disques[1]}
          fond={C.brique}
          texte={C.papier}
          chiffre={COUL.creme}
        />
        <DisqueGrand
          n="3"
          legende={disques[2]}
          fond={C.mocha}
          texte={C.ivoireClair}
          chiffre={COUL.miel}
        />
      </View>
    </View>
  );
}

/** Titre de section : Manrope 800 serré, accent en Fraunces italique brique foncé. */
export function Titre2({ avant, accent }: { avant: string; accent: string }) {
  return (
    <View style={{ paddingBottom: mm(0.85) }}>
      <Text
        style={{
          ...XB,
          fontSize: 15,
          lineHeight: 1.1,
          letterSpacing: -0.45,
          color: C.texte,
          marginTop: -mm(0.85),
        }}
      >
        {txt(avant)}
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontWeight: "normal",
            letterSpacing: 0,
            color: C.briqueFoncee,
          }}
        >
          {txt(accent)}
        </Text>
      </Text>
    </View>
  );
}

/** Un pas numéroté : carte blanche, pastille braise à gauche. Le texte porte ses mots forts entre `**`. */
export function CartePas({ n, texte }: { n: number; texte: string }) {
  return (
    <View style={{ position: "relative" }}>
      <Relief rayon={3} bas={1.3} force={0.11} />
      <View
        style={{
          backgroundColor: C.papier,
          borderRadius: mm(3),
          paddingTop: mm(2.4),
          paddingBottom: mm(2.4),
          paddingRight: mm(4),
          paddingLeft: mm(12),
        }}
      >
        <View
          style={{
            position: "absolute",
            left: mm(3),
            top: mm(2.4),
            width: mm(6),
            height: mm(6),
            borderRadius: 99,
            backgroundColor: C.braise,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Text style={{ ...XB, fontSize: 11, color: C.encre, lineHeight: 1, marginTop: -mm(0.9) }}>
            {n}
          </Text>
        </View>
        <Riche texte={texte} style={{ fontSize: 11, lineHeight: 1.3, color: C.texte }} />
      </View>
    </View>
  );
}

/** La croix de la liste « Ce que vous ne dites pas » (le glyphe n'est pas dans la police : tracée). */
function Croix() {
  const t = mm(2.9);
  return (
    <Svg viewBox="0 0 10 10" style={{ width: t, height: t }}>
      <Path
        d="M1.5 1.5 L8.5 8.5 M8.5 1.5 L1.5 8.5"
        stroke={C.corail}
        strokeWidth={2}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

/** Carte mocha « Ce que vous ne dites pas » / « Ce qui suspend » : titre 800, liste à croix, note. */
export function CarteSombre({
  titre,
  liste,
  note,
}: {
  titre: string;
  liste?: readonly string[];
  note: string;
}) {
  return (
    <View style={{ flex: 1, position: "relative" }}>
      <Relief rayon={5} bas={1.8} force={0.14} />
      <View
        style={{
          flexGrow: 1,
          backgroundColor: C.mocha,
          borderRadius: mm(5),
          paddingVertical: mm(4.5),
          paddingHorizontal: mm(5),
        }}
      >
        <Text style={{ ...XB, fontSize: 12.5, lineHeight: 1.4, color: C.ivoireClair }}>
          {txt(titre)}
        </Text>
        {liste ? (
          <View style={{ marginTop: mm(2) }}>
            {liste.map((x, i) => (
              <View
                key={x}
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  gap: mm(1.2),
                  marginTop: i === 0 ? 0 : mm(1.5),
                  height: mm(5.19),
                }}
              >
                <Croix />
                <Text style={{ ...XB, fontSize: 10.5, color: C.ivoireClair }}>{txt(x)}</Text>
              </View>
            ))}
          </View>
        ) : null}
        <View style={{ marginTop: mm(2) }}>
          <Riche texte={note} style={{ fontSize: 10.5, lineHeight: 1.4, color: COUL.note }} />
        </View>
      </View>
    </View>
  );
}

/** Carte miel (« Le mot juste », « La TVA ») : titre 800 puis ce qu'on lui met dedans. */
export function CarteMiel({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <View style={{ flex: 1, position: "relative" }}>
      <Relief rayon={5} bas={1.6} force={0.11} />
      <View
        style={{
          flexGrow: 1,
          backgroundColor: COUL.miel,
          borderRadius: mm(5),
          paddingVertical: mm(4.5),
          paddingHorizontal: mm(5),
        }}
      >
        <Text style={{ ...XB, fontSize: 12.5, lineHeight: 1.4, color: C.texte }}>{txt(titre)}</Text>
        {children}
      </View>
    </View>
  );
}

/** Le pied : une ligne centrée sur fond mocha, 9 pt gras ; `droite` (facultatif) se pose à droite. */
export function PiedApporteur({ gauche, droite }: { gauche: string; droite?: string | undefined }) {
  const style = { fontFamily: F.sans, fontWeight: GRAS, fontSize: 9, color: C.papier } as const;
  return (
    <View
      style={{
        width: mm(L),
        height: mm(H_PIED),
        backgroundColor: C.mocha,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ ...style, letterSpacing: 0.18 }}>{txt(gauche)}</Text>
      {droite ? (
        <Text style={{ ...style, position: "absolute", right: mm(MARGE), top: mm(3.4) }}>
          {txt(droite)}
        </Text>
      ) : null}
    </View>
  );
}

/**
 * La page entière d'un document d'apporteur : alerte, hero, bande de disques, corps (ivoire, `children`
 * posés de haut en bas, entre marges de 13 mm), pied. `fp` = fond perdu de la sortie (toujours 0 : « bureau »).
 */
export function PageApporteur({
  fp = 0,
  alerte,
  titre,
  chapo,
  largeurChapo,
  disques,
  pied,
  children,
}: {
  fp?: number;
  alerte: string;
  titre: { avant: string; accent: string };
  chapo: string;
  /** Mesure (mm) du chapô : la maquette le fait passer à la ligne à son endroit (42 ch). */
  largeurChapo?: number | undefined;
  disques: readonly [string, string, string];
  pied: { gauche: string; droite?: string | undefined };
  children: ReactNode;
}) {
  return (
    <View
      style={{
        width: mm(L + 2 * fp),
        height: mm(H + 2 * fp),
        backgroundColor: C.ivoire,
        paddingTop: mm(fp),
        paddingBottom: mm(fp),
        paddingLeft: mm(fp),
        paddingRight: mm(fp),
      }}
    >
      <Alerte texte={alerte} />
      <HeroApporteur titre={titre} chapo={chapo} largeurChapo={largeurChapo} />
      <View style={{ height: mm(5) }} />
      <BandeDisques disques={disques} />
      <View style={{ flex: 1, paddingHorizontal: mm(PAD), paddingTop: mm(2.5) }}>{children}</View>
      <PiedApporteur gauche={pied.gauche} droite={pied.droite} />
    </View>
  );
}

/** Intervalle vertical de la maquette (mm). */
export const Espace = ({ h }: { h: number }) => <View style={{ height: mm(h) }} />;
