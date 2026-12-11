// Les FICHES de support remises à un client, en vrai PDF : UN gabarit pour toutes (hero sombre + logo, bande
// safran en biais avec cartes, blocs prix/garantie, bande contact mocha + QR, pied). Module SERVEUR, appelé
// seulement par la route `supports/fiche/[cle]/pdf` ; il ne lit ni la base ni le dossier : tout vient du
// `ModeleFiche` (pur). Reproduit les maquettes S02 / S03 validées par Will.
// Qualité d'impression : tout est VECTORIEL (polices incorporées, logo en chemins, QR en rectangles), UNE page.
// Deux sorties (SPEC-IMPRESSION-VISTAPRINT) : « imprimeur » = A4 + fond perdu de 3 mm sur les quatre côtés
// (216 × 303 mm : fonds, bandes et halos vont jusqu'au bord de la page, le contenu reste à 8 mm du bord) ;
// « bureau » = A4 exact, 210 × 297 mm, sans fond perdu. Palette « impression » (oranges plus mats) : ce PDF
// seulement. Limite connue : react-pdf sort du RVB ; la conversion en CMJN est faite par l'imprimeur.

import {
  ClipPath,
  Circle,
  Defs,
  Document,
  Font,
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

import { enBuffer, txt as txtBrut } from "@/features/conformite-rgpd/registre-pdf";
import { CONSULTATION, ENREGISTREMENT, enTeteContentDisposition } from "@/lib/content-disposition";

import { lireLogo } from "../carte-visite-logo";
import { hauteurTexte, tailleGrand } from "./fiche-mesure";
import { PHRASE_MISSION, PHRASE_STATUT } from "./mention";
import {
  IDENTITE_FICHE,
  type CouleursFiche,
  type ModeleFiche,
  versImpression,
} from "./modele-fiche";
import type { BlocFiche, CarteFiche, EncadreFiche } from "./types";

/**
 * Typographie française : espace insécable avant « : ; ? ! % € » et les sigles HT / TTC, après « et avant »,
 * dans les nombres à milliers, et entre les deux derniers mots d'un texte long (jamais un mot seul à la dernière ligne). Un signe de ponctuation ne commence jamais une ligne (« précis / : à distance »).
 */
export function typo(v: string | null | undefined): string {
  return (v ?? "")
    .replace(/[\u202f\u2009]/g, " ")
    .replace(/ ([:;?!%€»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0")
    .replace(/(\d) (?=\d{3}\b)/g, "$1\u00a0")
    .replace(/ (HT|TTC)\b/g, "\u00a0$1")
    .replace(
      /(\S) (\S{1,12})$/,
      (tout, avant: string, dernier: string, _pos: number, entier: string) =>
        entier.length > 32 ? `${avant}\u00a0${dernier}` : tout,
    );
}

/** Le texte d'une fiche, prêt pour le PDF : typographie, espaces fines sans glyphe, jamais vide. */
export function txt(v: string | null | undefined): string {
  return txtBrut(typo(v));
}

// Jamais de césure : le motif de coupure par défaut de react-pdf est ANGLAIS (« conc-ernées », « fi-nance »,
// « com-merciaux »). Un mot long passe entier à la ligne ; les hauteurs sont calculées pour cela (fiche-mesure.ts).
Font.registerHyphenationCallback((mot) => [mot]);

export const PT = 72 / 25.4;
export const mm = (v: number): number => v * PT;

/** Fond perdu (mm) de la sortie « imprimeur », sur les quatre côtés ; zone de sécurité (mm) en dedans. */
export const FP = 3;
export const SECU = 5;
/** Le bord du contenu, depuis le bord de la PAGE de la sortie « imprimeur » : FP + SECU = 8 mm. */
export const BORD_IMPRIMEUR = FP + SECU;

export type Sortie = "imprimeur" | "bureau";
export const SORTIES: readonly Sortie[] = ["imprimeur", "bureau"];

/** A4 fini, en points (sortie « bureau »). */
export const TAILLE_FICHE: [number, number] = [595.28, 841.89];
export const L = 210; // mm
export const H = 297; // mm
/** A4 + 3 mm de fond perdu de chaque côté : 216 × 303 mm (sortie « imprimeur »). */
export const PAGE_A4_MM = { bureau: [L, H], imprimeur: [L + 2 * FP, H + 2 * FP] } as const;
export const TAILLE_FICHE_IMPRIMEUR: [number, number] = [
  (PAGE_A4_MM.imprimeur[0] * 72) / 25.4,
  (PAGE_A4_MM.imprimeur[1] * 72) / 25.4,
];
/** A5 fini 148 × 210 mm ; avec 3 mm de fond perdu : 154 × 216 mm (S10, « pack de départ » ×50). */
export const L5 = 148; // mm
export const H5 = 210; // mm
export const PAGE_A5_MM = { bureau: [L5, H5], imprimeur: [L5 + 2 * FP, H5 + 2 * FP] } as const;
export const TAILLE_FICHE_A5: [number, number] = [(L5 * 72) / 25.4, (H5 * 72) / 25.4];
export const TAILLE_FICHE_A5_IMPRIMEUR: [number, number] = [
  (PAGE_A5_MM.imprimeur[0] * 72) / 25.4,
  (PAGE_A5_MM.imprimeur[1] * 72) / 25.4,
];
// Le fond perdu de la sortie en cours (0 pour « bureau ») est passé en PROP `fp` à chaque bloc qui va jusqu'au
// bord : pas de contexte React, ce module serveur n'est pas un composant client.
export const MARGE = 14; // mm, depuis le bord FINI (donc ≥ 8 mm du bord de la page dans les deux sorties)
/** Palette d'impression de l'identité : le code du PDF, jamais celui de l'écran. */
export const C = Object.fromEntries(
  Object.entries(IDENTITE_FICHE).map(([k, v]) => [k, versImpression(v)]),
) as unknown as typeof IDENTITE_FICHE;
export const F = { serif: "Fraunces", sans: "Manrope" } as const;
/**
 * Le QR (SPEC § 6) : correction M, module de 0,76 mm (≥ 0,4), marge blanche de 3,6 mm (≥ 3,5), CÔTÉ DU CODE NOIR
 * ≥ 22 mm (29 modules × 0,76 = 22,04 mm pour une adresse /c/<code>) : deux exigences distinctes, la marge n'entre
 * pas dans le côté. `cote` est la zone entière (code + marge des deux côtés) ; elle suit le nombre de modules.
 */
export const MODULE_QR_MM = 0.76;
export const SILENCE_QR_MM = 3.6;
export function geometrieQr(url: string): { modules: number; code: number; cote: number } {
  const n = QRCode.create(url, { errorCorrectionLevel: "M" }).modules.size;
  const code = n * MODULE_QR_MM;
  return { modules: n, code, cote: code + 2 * SILENCE_QR_MM };
}
/** Le QR ne se pose que sur du blanc pur, en #14100e (l'encre de la charte). */
export const ENCRE_QR = "#14100e";

export const GRAS = "bold" as const;

/** Mise en forme propre à chaque fiche (la structure est la même). */
export interface Theme {
  contactFond: string;
  contactDisque: { couleur: string; opacite: number };
  pied: string;
  carteStyle: "etapes" | "tuiles" | "frise";
  /** Fond et texte du bloc « mise en avant ». */
  miseEnAvant: {
    fond: string;
    texte: string;
    grand: string;
    accent: string;
    disque: string | null;
  };
  hauteurHero: number;
  tailleTitre: number;
  /** Hauteur (mm) du bloc contact et du bloc « mise en avant » : réduites sur la fiche dense (S04). */
  hauteurContact: number;
  hauteurAppel: number;
  /** Corps (pt) du texte courant des cartes et des blocs : 10,5 ; 9 sur la fiche dense (frise, S04). */
  corps: number;
  /** Corps (pt) du duo d'encadrés (sanctions, TVA…). */
  corpsDuo: number;
}

/**
 * Hauteur (mm) que demande le contenu du hero : logo, surtitre, titre, chapô, pastilles, plus un souffle de
 * 4 mm. Un hero plus court que cela ferait passer le chapô ou les pastilles sous la bande.
 */
export function hauteurHeroNecessaire(m: ModeleFiche): number {
  const { hero } = m.textes;
  const large = hero.arche === "";
  const taille = themeDeBase(m).tailleTitre;
  const titre = hauteurTexte(
    `${hero.avant}${hero.accent}${hero.apres}`,
    large ? 176 : 140,
    taille,
    1.04,
    "serif", // gras pour le début, italique serré pour l'accent : la moyenne des deux
  );
  const surtitre = hero.surtitre ? (11 * 1.25) / PT + 1.5 : 0;
  const chapo = (large ? 2 : 3) + hauteurTexte(hero.chapo, large ? 170 : 138, 12, 1.25, "gras");
  let pastilles = 0;
  if (hero.pastilles.length > 0) {
    const maxMm = large ? 176 : 138;
    let rangees = 1;
    let courant = 0;
    for (const p of hero.pastilles) {
      const w = (p.length * 10.5 * 0.46) / PT + 7;
      if (courant > 0 && courant + 1.8 + w > maxMm) {
        rangees += 1;
        courant = w;
      } else {
        courant += (courant > 0 ? 1.8 : 0) + w;
      }
    }
    pastilles = (large ? 2.5 : 3.5) + rangees * ((10.5 * 1.4) / PT + 2.4) + (rangees - 1) * 1.8;
  }
  return Math.ceil(19 + surtitre + titre + chapo + pastilles + 3);
}

export function theme(m: ModeleFiche): Theme {
  const base = themeDeBase(m);
  const h = m.textes.hero.hauteur;
  // 60 mm au plus bas : l'arche (54 mm) doit tenir dans le hero.
  const plancher = m.textes.hero.arche === "" ? 0 : 60;
  const hauteurHero = Math.max(h ?? base.hauteurHero, hauteurHeroNecessaire(m), plancher);
  return { ...base, hauteurHero };
}

export function themeDeBase(m: ModeleFiche): Theme {
  const hauteur = m.textes.hauteurHero;
  if (m.textes.carteStyle === "tuiles" || m.textes.carteStyle === "frise") {
    return {
      contactFond: C.brique,
      contactDisque: { couleur: C.safran, opacite: 0.55 },
      pied: C.encre,
      carteStyle: m.textes.carteStyle,
      miseEnAvant: {
        fond: C.miel,
        texte: C.encre,
        grand: C.briqueFoncee,
        accent: C.briqueFoncee,
        disque: null,
      },
      // Un chapô long (S09 : 4 lignes) demande un hero plus haut ; sinon il passe sous la bande.
      hauteurHero: hauteur ?? 0,
      tailleTitre: m.textes.carteStyle === "frise" ? 26 : 32,
      hauteurContact:
        m.textes.carteStyle === "frise" || m.textes.contactCompact ? 42 : HAUTEUR_CONTACT,
      hauteurAppel: m.textes.carteStyle === "frise" ? 19 : 18,
      corps: m.textes.carteStyle === "frise" ? CORPS_DENSE : 10.5,
      corpsDuo: m.textes.carteStyle === "frise" ? CORPS_DUO_DENSE : 10.5,
    };
  }
  return {
    contactFond: C.mocha,
    contactDisque: { couleur: C.brique, opacite: 0.8 },
    pied: C.brique,
    carteStyle: "etapes",
    miseEnAvant: {
      fond: C.brique,
      texte: C.papier,
      grand: C.miel,
      accent: C.miel,
      disque: C.safran,
    },
    hauteurHero: hauteur ?? 0,
    tailleTitre: 28,
    hauteurContact: m.textes.contactCompact ? 42 : HAUTEUR_CONTACT,
    hauteurAppel: 18,
    corps: 10.5,
    corpsDuo: 10.5,
  };
}
/**
 * Le thème commun des maquettes (contact mocha + disque brique, pied brique, mise en avant brique) : la base
 * « etapes », quelle que soit la disposition de la fiche. Les pages sur mesure s'en servent pour `Contact` et `Pied`.
 */
export function themeMaquette(m: ModeleFiche): Theme {
  const { hauteurHero: _h, ...textes } = m.textes;
  return themeDeBase({ ...m, textes: { ...textes, carteStyle: "etapes" } });
}

export function Logo({ hauteur }: { hauteur: number }) {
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

/** QR vectoriel sur blanc pur : modules #14100e fusionnés par plages d'une ligne, correction M, jamais sur dégradé. */
export function CodeQr({ url }: { url: string }) {
  const qr = QRCode.create(url, { errorCorrectionLevel: "M" });
  const n = qr.modules.size;
  const calme = SILENCE_QR_MM / MODULE_QR_MM;
  const total = n + 2 * calme;
  const rects: { x: number; y: number; w: number }[] = [];
  for (let y = 0; y < n; y++) {
    let debut = -1;
    for (let x = 0; x <= n; x++) {
      const noir = x < n && qr.modules.get(x, y) === 1;
      if (noir && debut < 0) debut = x;
      if (!noir && debut >= 0) {
        rects.push({ x: debut + calme, y: y + calme, w: x - debut });
        debut = -1;
      }
    }
  }
  const cote = mm(geometrieQr(url).cote);
  return (
    <Svg viewBox={`0 0 ${total} ${total}`} style={{ width: cote, height: cote }}>
      <Rect x={0} y={0} width={total} height={total} fill="#ffffff" />
      {rects.map((r, i) => (
        <Rect key={i} x={r.x} y={r.y} width={r.w} height={1} fill={ENCRE_QR} />
      ))}
    </Svg>
  );
}

export function Hero({ m, t, fp }: { m: ModeleFiche; t: Theme; fp: number }) {
  const W = mm(L + 2 * fp);
  const HH = mm(t.hauteurHero + fp);
  const { hero } = m.textes;
  const dx = mm(fp);
  // Sans arche (S04, fiche dense), le titre et le chapô prennent toute la largeur utile.
  const large = hero.arche === "";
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
          cx={W - mm(20) - dx}
          cy={mm(10) + dx}
          r={mm(75)}
          fill="url(#coin1)"
          clipPath="url(#clipHero)"
        />
        <Circle
          cx={mm(5) + dx}
          cy={HH - mm(5)}
          r={mm(70)}
          fill="url(#coin1)"
          clipPath="url(#clipHero)"
        />
        <Circle
          cx={W - mm(22) - dx}
          cy={mm(20) + dx}
          r={mm(44)}
          fill="none"
          stroke={C.miel}
          strokeOpacity={0.55}
          strokeWidth={mm(3)}
          clipPath="url(#clipHero)"
        />
        {m.couleurs.liseré ? (
          <Rect x={0} y={HH - mm(2)} width={W} height={mm(2)} fill={m.couleurs.liseré} />
        ) : null}
      </Svg>
      <View style={{ position: "absolute", left: mm(MARGE + fp), top: mm(6 + fp) }}>
        <Logo hauteur={12} />
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(MARGE + fp),
          top: mm(19 + fp),
          width: mm(large ? 176 : 140),
        }}
      >
        {hero.surtitre ? (
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 11,
              color: C.miel,
              marginBottom: mm(1.5),
            }}
          >
            {txt(hero.surtitre)}
          </Text>
        ) : null}
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: t.tailleTitre,
            lineHeight: 1.04,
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
            fontWeight: GRAS,
            fontSize: 12,
            lineHeight: 1.25,
            color: C.ivoireClair,
            marginTop: mm(large ? 2 : 3),
            width: mm(large ? 170 : 138),
          }}
        >
          {txt(hero.chapo)}
        </Text>
        {hero.pastilles.length === 0 ? null : (
          <View
            style={{
              flexDirection: "row",
              flexWrap: "wrap",
              marginTop: mm(large ? 2.5 : 3.5),
              gap: mm(1.8),
              width: mm(large ? 176 : 138),
            }}
          >
            {hero.pastilles.map((p, i) => (
              <View
                key={i}
                style={{
                  backgroundColor: [C.safran, C.miel, C.mandarine][i % 3] ?? C.safran,
                  borderRadius: 99,
                  paddingVertical: mm(1.2),
                  paddingHorizontal: mm(3.5),
                }}
              >
                <Text
                  style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.encre }}
                >
                  {txt(p)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </View>
    </View>
  );
}

export function Arche({
  texte,
  hauteurHero,
  fp,
}: {
  texte: string;
  hauteurHero: number;
  fp: number;
}) {
  if (!texte) return null;
  const w = mm(40);
  const h = mm(54);
  const r = w / 2;
  return (
    <View
      style={{
        position: "absolute",
        left: mm(L - 14 - 40 + fp),
        top: mm(hauteurHero + fp + 8 - 54),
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
          fontSize: 52,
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

/** Fond d'une bande pleine largeur (fond perdu compris) : safran, haut et bas en biais, disque braise. */
export function FondBande({ hauteur, fp }: { hauteur: number; fp: number }) {
  const W = mm(L + 2 * fp);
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
        cx={W - mm(11) - mm(fp)}
        cy={mm(9)}
        r={mm(23)}
        fill={C.braise}
        fillOpacity={0.9}
        clipPath="url(#clipBande)"
      />
    </Svg>
  );
}

export function Disque({ n, fond, texte }: { n: string; fond: string; texte: string }) {
  return (
    <View
      style={{
        width: mm(9),
        height: mm(9),
        borderRadius: 99,
        backgroundColor: fond,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 13, color: texte }}>{n}</Text>
    </View>
  );
}

/** « Audit » / « Le matin » : le nom de l'offre, petit, au-dessus du titre bénéfice. */
/** `etire` : l'étiquette prend la place restante d'une ligne (tuiles) ; dans une colonne (frise), pas de flex. */
export function Etiquette({
  c,
  sombre,
  etire = false,
}: {
  c: CarteFiche;
  sombre: boolean;
  etire?: boolean;
}) {
  if (!c.etiquette) return null;
  return (
    <Text
      style={{
        ...(etire ? { flex: 1 } : {}),
        fontFamily: F.sans,
        fontWeight: GRAS,
        fontSize: 10.5,
        color: sombre ? C.miel : C.briqueFoncee,
      }}
    >
      {txt(c.etiquette)}
    </Text>
  );
}

/** Largeur utile (mm) du texte d'une carte « étapes » : trois cartes, 4 mm entre elles, 4 mm de marge intérieure. */
const LARGEUR_TEXTE_ETAPE = (L - 2 * MARGE - 8) / 3 - 8;

/** Hauteur (mm) du contenu d'une carte « étapes » : calculée sur son texte, jamais devinée. */
export function hauteurCarteEtape(c: CarteFiche): number {
  const rangee = Math.max(
    9,
    c.etiquette ? hauteurTexte(c.etiquette, LARGEUR_TEXTE_ETAPE - 11, 10.5, 1.2, "gras") : 0,
  );
  return (
    8 +
    rangee +
    2 +
    hauteurTexte(c.titre, LARGEUR_TEXTE_ETAPE, 12.5, 1.15, "gras") +
    1.2 +
    hauteurTexte(c.texte, LARGEUR_TEXTE_ETAPE, 10.5, 1.28) +
    0.5
  );
}

/** Hauteur commune (mm) des cartes « étapes » : 50 mm au moins, plus si un texte le demande. */
export function hauteurCartesEtapes(cartes: readonly CarteFiche[]): number {
  return Math.ceil(Math.max(50, ...cartes.map(hauteurCarteEtape)));
}

/** Hauteur (mm) de la bande safran « étapes » : les cartes + 12 mm. */
export function hauteurBandeEtapes(cartes: readonly CarteFiche[]): number {
  return hauteurCartesEtapes(cartes) + 10;
}

export function Etapes({ m, fp }: { m: ModeleFiche; fp: number }) {
  const fonds = [m.couleurs.carteDouce, C.mocha, C.miel];
  const carte = hauteurCartesEtapes(m.textes.cartes);
  const hauteur = carte + 10;
  return (
    <View style={{ height: mm(hauteur), width: mm(L + 2 * fp) }}>
      <FondBande hauteur={hauteur} fp={fp} />
      <View
        style={{
          flexDirection: "row",
          gap: mm(4),
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(5),
        }}
      >
        {m.textes.cartes.map((c: CarteFiche, i: number) => {
          const sombre = i === 1;
          return (
            <View
              key={c.numero}
              style={{
                flex: 1,
                height: mm(carte),
                borderRadius: mm(6),
                backgroundColor: fonds[i] ?? C.miel,
                paddingVertical: mm(4),
                paddingHorizontal: mm(4),
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: mm(2) }}>
                <Disque
                  n={c.numero}
                  fond={sombre ? C.safran : C.encre}
                  texte={sombre ? C.encre : C.miel}
                />
                <Etiquette c={c} sombre={sombre} etire />
              </View>
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: 12.5,
                  lineHeight: 1.15,
                  marginTop: mm(2),
                  color: sombre ? C.ivoireClair : C.texte,
                }}
              >
                {txt(c.titre)}
              </Text>
              <Text
                style={{
                  fontFamily: F.sans,
                  fontSize: 10.5,
                  lineHeight: 1.28,
                  marginTop: mm(1.2),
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

/** Largeur utile (mm) du texte d'une tuile : deux tuiles, 4 mm entre elles, 4,5 mm de marge, disque de 9 mm. */
const LARGEUR_TEXTE_TUILE = (L - 2 * MARGE - 4) / 2 - 9 - 9 - 3;

/** Hauteur (mm) du contenu d'une tuile. */
export function hauteurCarteTuile(c: CarteFiche): number {
  const haut = c.etiquette || c.pastille ? 5.4 : 0;
  return (
    6 +
    haut +
    0.8 +
    hauteurTexte(c.titre, LARGEUR_TEXTE_TUILE, 12, 1.15, "gras") +
    0.8 +
    hauteurTexte(c.texte, LARGEUR_TEXTE_TUILE, 10.5, 1.22) +
    0.5
  );
}

/** Hauteur (mm) de chaque rangée de tuiles : deux tuiles par rangée, la plus haute fixe la rangée. */
export function hauteursRangeesTuiles(cartes: readonly CarteFiche[]): number[] {
  const nb = cartes.length;
  const rangees = Math.max(2, Math.ceil(nb / 2));
  // Quatre tuiles : deux rangées de 30 mm au moins (S02). Six tuiles : trois rangées de 21 mm au moins (S07).
  const plancher = nb <= 4 ? 30 : 21;
  return Array.from({ length: rangees }, (_, r) =>
    Math.ceil(Math.max(plancher, ...cartes.slice(2 * r, 2 * r + 2).map(hauteurCarteTuile))),
  );
}

/** Hauteur (mm) de la bande des tuiles. */
export function hauteurBandeTuiles(cartes: readonly CarteFiche[]): number {
  const h = hauteursRangeesTuiles(cartes);
  return h.reduce((a, b) => a + b, 0) + (h.length - 1) * 3 + 10;
}

export function Tuiles({ m, fp }: { m: ModeleFiche; fp: number }) {
  const douce = m.cle === "neutre" ? C.papier : m.couleurs.carteDouce;
  const fonds = [douce, C.mocha, C.miel, douce, douce, C.miel];
  const hauteurs = hauteursRangeesTuiles(m.textes.cartes);
  const hauteur = hauteurBandeTuiles(m.textes.cartes);
  return (
    <View style={{ height: mm(hauteur), width: mm(L + 2 * fp) }}>
      <FondBande hauteur={hauteur} fp={fp} />
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          gap: mm(3),
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(5),
        }}
      >
        {m.textes.cartes.map((c, i) => {
          const sombre = i === 1;
          return (
            <View
              key={c.numero}
              style={{
                width: mm((L - 2 * MARGE - 4) / 2),
                height: mm(hauteurs[Math.floor(i / 2)] ?? 30),
                borderRadius: mm(6),
                backgroundColor: fonds[i] ?? C.miel,
                paddingVertical: mm(3),
                paddingHorizontal: mm(4.5),
                flexDirection: "row",
                gap: mm(3),
              }}
            >
              <Disque
                n={c.numero}
                fond={sombre ? C.safran : C.encre}
                texte={sombre ? C.encre : C.miel}
              />
              <View style={{ flex: 1 }}>
                <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                  <Etiquette c={c} sombre={sombre} etire />
                  {c.pastille ? (
                    <View
                      style={{
                        backgroundColor: sombre ? C.safran : C.encre,
                        borderRadius: 99,
                        paddingVertical: mm(0.3),
                        paddingHorizontal: mm(2.5),
                      }}
                    >
                      <Text
                        style={{
                          fontFamily: F.sans,
                          fontWeight: GRAS,
                          fontSize: 10,
                          color: sombre ? C.encre : C.ivoireClair,
                        }}
                      >
                        {txt(c.pastille)}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text
                  style={{
                    fontFamily: F.sans,
                    fontWeight: GRAS,
                    fontSize: 12,
                    lineHeight: 1.15,
                    marginTop: mm(0.8),
                    color: sombre ? C.ivoireClair : C.texte,
                  }}
                >
                  {txt(c.titre)}
                </Text>
                <Text
                  style={{
                    fontFamily: F.sans,
                    fontSize: 10.5,
                    lineHeight: 1.22,
                    marginTop: mm(0.8),
                    color: sombre ? C.ivoireClair : C.texte,
                  }}
                >
                  {txt(c.texte)}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Rectangle arrondi avec disque décoratif coupé (clip), pour vedette et mise en avant. */
export function FondArrondi({
  largeur,
  hauteur,
  fond,
  disque,
  rayon = 21,
}: {
  largeur: number;
  hauteur: number;
  fond: string;
  disque: string | null;
  rayon?: number;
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
        <Circle cx={W} cy={HH + mm(2)} r={mm(rayon)} fill={disque} clipPath="url(#clipArrondi)" />
      ) : null}
    </Svg>
  );
}

export const LARGEUR_BLOC = L - 2 * MARGE;

export function Vedette({ b, fp }: { b: Extract<BlocFiche, { type: "vedette" }>; fp: number }) {
  const hauteur = b.garantie ? 47 : 30;
  return (
    <View
      style={{
        width: mm(LARGEUR_BLOC),
        height: mm(hauteur),
        marginLeft: mm(MARGE + fp),
      }}
    >
      <FondArrondi largeur={LARGEUR_BLOC} hauteur={hauteur} fond={C.brique} disque={C.safran} />
      <View style={{ position: "absolute", left: mm(7), top: mm(4.5), width: mm(108) }}>
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 17, color: C.papier }}>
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
            fontSize: 10.5,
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
          top: mm(4.5),
          backgroundColor: C.encre,
          borderRadius: mm(5),
          paddingVertical: mm(2.5),
          paddingHorizontal: mm(5),
          alignItems: "center",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 21, color: C.miel }}>
          {txt(b.prix)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            color: C.ivoireClair,
            marginTop: mm(0.5),
          }}
        >
          {txt(b.prixSous)}
        </Text>
      </View>
      {b.garantie ? (
        <View style={{ position: "absolute", left: mm(7), right: mm(7), top: mm(25) }}>
          <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.miel }}>
            {txt(b.garantie.etiquette)}
          </Text>
          <Text
            style={{
              fontFamily: F.sans,
              fontWeight: GRAS,
              fontSize: 10.5,
              lineHeight: 1.3,
              color: C.papier,
              marginTop: mm(0.8),
            }}
          >
            {txt(b.garantie.phrase)}
          </Text>
          <Text
            style={{
              fontFamily: F.sans,
              fontSize: 10.5,
              lineHeight: 1.3,
              color: C.papier,
              marginTop: mm(0.8),
            }}
          >
            {txt(b.garantie.condition)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export function Garantie({
  b,
  m,
  fp,
}: {
  b: Extract<BlocFiche, { type: "garantie" }>;
  m: ModeleFiche;
  fp: number;
}) {
  return (
    <View
      style={{
        marginHorizontal: mm(MARGE + fp),
        borderWidth: mm(1.2),
        borderColor: C.brique,
        borderRadius: mm(7),
        backgroundColor: C.papier,
        paddingVertical: mm(5),
        paddingHorizontal: mm(7),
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
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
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
          fontWeight: GRAS,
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

/** Géométrie (mm) d'une « mise en avant » : colonne du grand mot, début et largeur du texte. */
function geometrieMiseEnAvant(largeur: number) {
  const petit = largeur < LARGEUR_BLOC;
  const colonne = petit ? 30 : 38;
  const gauche = petit ? 3 : 5;
  const debutTexte = petit ? 36 : 46;
  const largeurTexte = largeur - debutTexte - (petit ? 9 : 4);
  return { petit, colonne, gauche, debutTexte, largeurTexte };
}

/**
 * Hauteur (mm) d'une « mise en avant » : `minimum` (celle du thème), plus si le texte ou la colonne du grand
 * mot le demandent : le cadre prend la hauteur de son contenu, jamais l'inverse.
 */
export function hauteurMiseEnAvant(
  b: Extract<BlocFiche, { type: "mise-en-avant" }>,
  minimum: number,
  suite?: string,
  largeur: number = LARGEUR_BLOC,
): number {
  const g = geometrieMiseEnAvant(largeur);
  const droite =
    hauteurTexte(`${b.titre}${b.accent}`, g.largeurTexte, 15, 1.2, "gras") +
    1 +
    hauteurTexte(suite ? `${b.texte} ${suite}` : b.texte, g.largeurTexte, 10.5, 1.3);
  const gauche =
    (tailleGrand(b.grand, g.colonne - 2) * 1.2) / PT +
    hauteurTexte(b.sous, g.colonne - 2, 10.5, 1.2, "gras");
  return Math.ceil(Math.max(minimum, droite + 5.5, gauche + 5.5) * 2) / 2;
}

export function MiseEnAvant({
  b,
  t,
  suite,
  fp,
  largeur = LARGEUR_BLOC,
  hauteur = t.hauteurAppel,
  marge = MARGE,
}: {
  fp: number;
  b: Extract<BlocFiche, { type: "mise-en-avant" }>;
  t: Theme;
  /** Phrase ajoutée au texte (le QR de l'appel à l'action). */
  suite?: string;
  /** Largeur et hauteur MINIMALE du bloc (mm), marge gauche depuis le bord fini : A4 par défaut, A5 pour S10. */
  largeur?: number;
  hauteur?: number;
  marge?: number;
}) {
  const e = t.miseEnAvant;
  const { petit, colonne, gauche, debutTexte, largeurTexte } = geometrieMiseEnAvant(largeur);
  const h = hauteurMiseEnAvant(b, hauteur, suite, largeur);
  return (
    <View style={{ width: mm(largeur), height: mm(h), marginLeft: mm(marge + fp) }}>
      <FondArrondi
        largeur={largeur}
        hauteur={h}
        fond={e.fond}
        disque={e.disque}
        rayon={petit ? 13 : 21}
      />
      <View
        style={{
          position: "absolute",
          left: mm(gauche),
          top: 0,
          bottom: 0,
          width: mm(colonne),
          justifyContent: "center",
          alignItems: "center",
          paddingHorizontal: mm(1),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: tailleGrand(b.grand, colonne - 2),
            color: e.grand,
          }}
        >
          {txt(b.grand)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 10.5,
            color: e.texte,
            textAlign: "center",
          }}
        >
          {txt(b.sous)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          left: mm(debutTexte),
          top: 0,
          bottom: 0,
          width: mm(largeurTexte),
          justifyContent: "center",
        }}
      >
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 15, color: e.texte }}>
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
          {txt(suite ? `${b.texte} ${suite}` : b.texte)}
        </Text>
      </View>
    </View>
  );
}

/** Un paragraphe : attaque en gras, puis le texte ; pastille facultative à droite (« Sur devis »). */
export function Note({
  b,
  fp,
  largeur = LARGEUR_BLOC,
  marge = MARGE,
}: {
  b: Extract<BlocFiche, { type: "note" }>;
  fp: number;
  largeur?: number;
  marge?: number;
}) {
  return (
    <View
      style={{
        width: mm(largeur),
        marginLeft: mm(marge + fp),
        flexDirection: "row",
        alignItems: "center",
        justifyContent: "space-between",
        gap: mm(3),
      }}
    >
      <Text
        style={{ fontFamily: F.sans, fontSize: 10.5, lineHeight: 1.3, color: C.texte, flex: 1 }}
      >
        {b.titre ? (
          <Text style={{ fontFamily: F.sans, fontWeight: GRAS, color: C.briqueFoncee }}>
            {txt(b.titre)}
          </Text>
        ) : null}
        {txt(b.texte)}
      </Text>
      {b.pastille ? (
        <View
          style={{
            backgroundColor: C.encre,
            borderRadius: 99,
            paddingVertical: mm(0.8),
            paddingHorizontal: mm(3),
          }}
        >
          <Text
            style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.ivoireClair }}
          >
            {txt(b.pastille)}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

/** Des traits à remplir à la main, sur une carte blanche (S10). */
export function Lignes({
  b,
  fp,
  largeur,
  marge,
}: {
  b: Extract<BlocFiche, { type: "lignes" }>;
  fp: number;
  largeur: number;
  marge: number;
}) {
  return (
    <View
      style={{
        width: mm(largeur),
        marginLeft: mm(marge + fp),
        backgroundColor: "#ffffff",
        borderRadius: mm(5),
        paddingTop: mm(4),
        paddingBottom: mm(2),
        paddingHorizontal: mm(5),
      }}
    >
      <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 13, color: C.texte }}>
        {txt(b.titre)}
        <Text
          style={{
            fontFamily: F.serif,
            fontStyle: "italic",
            fontWeight: "normal",
            color: C.briqueFoncee,
          }}
        >
          {txt(b.accent)}
        </Text>
      </Text>
      {Array.from({ length: b.nombre }, (_, i) => (
        <View
          key={i}
          style={{ height: mm(7), borderBottomWidth: mm(0.4), borderBottomColor: C.texteDoux }}
        />
      ))}
    </View>
  );
}

/** S04 : quatre colonnes dans la bande safran (une date par colonne : date, état, titre, texte). */
const ECART_FRISE = 3;
/** Corps (pt) du texte des colonnes de la frise et des blocs de la fiche dense : celui des maquettes (9 à 9,5 pt). */
export const CORPS_DENSE = 9;
/** Corps (pt) des deux encadrés « sanctions / par où commencer » de la fiche dense : un peu plus grand que le reste. */
export const CORPS_DUO_DENSE = 9.5;

/**
 * Largeur (mm) de chaque colonne de la frise : on part d'une répartition ∝ longueur du texte, puis on déplace de
 * la largeur de la colonne la plus basse vers la plus haute (pas de 1 mm) tant que la hauteur maximale baisse :
 * les quatre colonnes finissent à peu près de la même hauteur, sans blanc perdu.
 */
export function largeursFrise(cartes: readonly CarteFiche[]): number[] {
  const poids = cartes.map((c) => c.texte.length + c.titre.length + 40);
  const total = poids.reduce((x, y) => x + y, 0);
  const utile = L - 2 * MARGE - (cartes.length - 1) * ECART_FRISE;
  const l = poids.map((p) => (utile * p) / total);
  const cout = (w: number[]): number => {
    const h = cartes.map((c, i) => hauteurCarteFrise(c, w[i] ?? 40));
    return Math.max(...h) * 1000 + h.reduce((x, y) => x + y * y, 0) / 1000;
  };
  for (let k = 0; k < 120; k++) {
    let meilleur = cout(l);
    let choix: [number, number, number] | null = null;
    for (const pas of [1, 2, 4, 8]) {
      for (let i = 0; i < l.length; i++) {
        for (let j = 0; j < l.length; j++) {
          if (i === j || (l[i] ?? 0) - pas < 30) continue;
          const essai = l.slice();
          essai[i] = (essai[i] ?? 0) - pas;
          essai[j] = (essai[j] ?? 0) + pas;
          const c = cout(essai);
          if (c < meilleur - 1e-9) {
            meilleur = c;
            choix = [i, j, pas];
          }
        }
      }
    }
    if (!choix) break;
    l[choix[0]] = (l[choix[0]] ?? 0) - choix[2];
    l[choix[1]] = (l[choix[1]] ?? 0) + choix[2];
  }
  return l;
}

/** Hauteur (mm) du contenu d'une colonne de la frise. */
export function hauteurCarteFrise(c: CarteFiche, largeur: number): number {
  const w = largeur - 6;
  return (
    6 +
    (c.etiquette ? hauteurTexte(c.etiquette, w, 10.5, 1.2, "gras") : 0) +
    (c.pastille ? hauteurTexte(c.pastille, w, 10.5, 1.2, "gras") : 0) +
    1.2 +
    hauteurTexte(c.titre, w, 11.5, 1.12, "gras") +
    1 +
    hauteurTexte(c.texte, w, CORPS_DENSE, 1.22) +
    0.5
  );
}

/** Hauteur (mm) des colonnes de la frise : `minimum` (celle du texte de la fiche), plus si un texte le demande. */
export function hauteurCartesFrise(cartes: readonly CarteFiche[], minimum = 52): number {
  const l = largeursFrise(cartes);
  return Math.ceil(Math.max(minimum, ...cartes.map((c, i) => hauteurCarteFrise(c, l[i] ?? 40))));
}

export function Frise({ m, fp }: { m: ModeleFiche; fp: number }) {
  const fonds = [C.papier, C.mocha, C.miel, C.papier];
  const carte = hauteurCartesFrise(m.textes.cartes, m.textes.hauteurCarte ?? 52);
  const hauteur = carte + 10;
  const gap = ECART_FRISE;
  const largeurs = largeursFrise(m.textes.cartes);
  return (
    <View style={{ height: mm(hauteur), width: mm(L + 2 * fp) }}>
      <FondBande hauteur={hauteur} fp={fp} />
      <View
        style={{
          flexDirection: "row",
          gap: mm(gap),
          paddingHorizontal: mm(MARGE + fp),
          paddingTop: mm(4.5),
        }}
      >
        {m.textes.cartes.map((c: CarteFiche, i: number) => {
          const sombre = i === 1;
          const encre = sombre ? C.ivoireClair : C.texte;
          return (
            <View
              key={c.numero}
              style={{
                width: mm(largeurs[i] ?? 40),
                height: mm(carte),
                borderRadius: mm(5),
                backgroundColor: fonds[i] ?? C.miel,
                paddingVertical: mm(3),
                paddingHorizontal: mm(3),
              }}
            >
              <Etiquette c={c} sombre={sombre} />
              {c.pastille ? (
                <Text
                  style={{
                    fontFamily: F.sans,
                    fontWeight: GRAS,
                    fontSize: 10.5,
                    color: sombre ? C.safran : C.brique,
                  }}
                >
                  {txt(c.pastille)}
                </Text>
              ) : null}
              <Text
                style={{
                  fontFamily: F.sans,
                  fontWeight: GRAS,
                  fontSize: 11.5,
                  lineHeight: 1.12,
                  marginTop: mm(1.2),
                  color: encre,
                }}
              >
                {txt(c.titre)}
              </Text>
              <Text
                style={{
                  fontFamily: F.sans,
                  fontSize: CORPS_DENSE,
                  lineHeight: 1.22,
                  marginTop: mm(1),
                  color: encre,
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

/** Titre de bloc : gras, avec les mots d'accent en italique (comme le hero). */
export function TitreBloc({
  titre,
  accent,
  taille = 14,
}: {
  titre: string;
  accent: string;
  taille?: number;
}) {
  return (
    <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: taille, color: C.texte }}>
      {txt(titre)}
      <Text
        style={{
          fontFamily: F.serif,
          fontStyle: "italic",
          fontWeight: "normal",
          color: C.briqueFoncee,
        }}
      >
        {txt(accent)}
      </Text>
    </Text>
  );
}

/** S04 : « Êtes-vous concerné ? » : trois constats à cocher, une seule case suffit. */
export function Test({ b, fp }: { b: Extract<BlocFiche, { type: "test" }>; fp: number }) {
  return (
    <View
      style={{
        marginHorizontal: mm(MARGE + fp),
        flexDirection: "row",
        alignItems: "center",
        borderRadius: mm(5),
        backgroundColor: C.papier,
        borderWidth: mm(0.5),
        borderColor: C.sable,
        paddingVertical: mm(1.1),
        paddingHorizontal: mm(5),
        gap: mm(6),
      }}
    >
      <View style={{ width: mm(52) }}>
        <TitreBloc titre={b.titre} accent={b.accent} taille={15} />
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.texteDoux }}>
          {txt(b.sous)}
        </Text>
      </View>
      <View style={{ flex: 1, gap: mm(0.9) }}>
        {b.items.map((it, i) => (
          <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: mm(2.5) }}>
            <Svg viewBox="0 0 10 10" style={{ width: mm(4.2), height: mm(4.2) }}>
              <Rect
                x={0.7}
                y={0.7}
                width={8.6}
                height={8.6}
                rx={1.5}
                fill="none"
                stroke={C.brique}
                strokeWidth={1.2}
              />
            </Svg>
            <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.texte }}>
              {txt(it)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** S04 : trois affirmations entendues, chacune suivie de la réponse (une ligne de pastille « Faux »). */
export function VraiFaux({
  b,
  fp,
  corps = 10.5,
}: {
  b: Extract<BlocFiche, { type: "vrai-faux" }>;
  fp: number;
  corps?: number;
}) {
  return (
    <View style={{ marginHorizontal: mm(MARGE + fp) }}>
      <TitreBloc titre={b.titre} accent={b.accent} taille={13} />
      <View style={{ marginTop: mm(0.8), gap: mm(0.8) }}>
        {b.items.map((it, i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: mm(3),
              backgroundColor: C.papier,
              borderLeftWidth: mm(1.6),
              borderLeftColor: C.braise,
              borderRadius: mm(2),
              paddingVertical: mm(0.6),
              paddingHorizontal: mm(3),
            }}
          >
            <Text
              style={{
                width: mm(50),
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: corps,
                lineHeight: 1.15,
                color: C.texte,
              }}
            >
              {txt(it.affirmation)}
            </Text>
            <Text
              style={{
                flex: 1,
                fontFamily: F.sans,
                fontSize: corps,
                lineHeight: 1.15,
                color: C.texte,
              }}
            >
              {txt(it.reponse)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/** S17 : étapes numérotées, titre en gras puis explication. */
export function Pas({ b, fp }: { b: Extract<BlocFiche, { type: "pas" }>; fp: number }) {
  return (
    <View style={{ marginHorizontal: mm(MARGE + fp), gap: mm(2.6) }}>
      {b.items.map((it, i) => (
        <View
          key={i}
          style={{
            flexDirection: "row",
            gap: mm(3.5),
            backgroundColor: C.papier,
            borderRadius: mm(3.5),
            paddingVertical: mm(2.8),
            paddingHorizontal: mm(4),
          }}
        >
          <Disque n={String(i + 1)} fond={C.braise} texte={C.encre} />
          <View style={{ flex: 1 }}>
            <Text
              style={{
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: 11.5,
                lineHeight: 1.2,
                color: C.texte,
              }}
            >
              {txt(it.titre)}
            </Text>
            <Text
              style={{
                fontFamily: F.sans,
                fontSize: 10.5,
                lineHeight: 1.28,
                marginTop: mm(0.8),
                color: C.texte,
              }}
            >
              {txt(it.texte)}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

/** Hauteur (mm) d'un encadré du duo, dans une colonne de `largeur` mm (marges de 4 mm comprises). */
export function hauteurEncadre(e: EncadreFiche, largeur: number, corps: number): number {
  const w = largeur - 8;
  return (
    4.4 +
    (12 * 1.2) / PT +
    0.8 +
    hauteurTexte(e.texte, w, corps, 1.2) +
    (e.detail ? 1.2 + hauteurTexte(e.detail, w, Math.max(8.5, corps - 0.5), 1.3) : 0)
  );
}

/** Largeurs (mm) des deux encadrés : la répartition qui rend la hauteur du plus haut la plus petite. */
export function largeursDuo(
  b: Extract<BlocFiche, { type: "duo" }>,
  corps: number,
): [number, number] {
  const utile = L - 2 * MARGE - 4;
  let meilleur: [number, number] = [utile / 2, utile / 2];
  let min = Infinity;
  for (let a = 60; a <= utile - 60; a += 1) {
    const h = Math.max(
      hauteurEncadre(b.clair, a, corps),
      hauteurEncadre(b.sombre, utile - a, corps),
    );
    if (h < min - 1e-9) {
      min = h;
      meilleur = [a, utile - a];
    }
  }
  return meilleur;
}

/** Deux encadrés côte à côte : un clair (détail permis), un mocha ; mêmes hauteurs, largeurs au plus juste. */
export function Duo({
  b,
  fp,
  corps = 10.5,
}: {
  b: Extract<BlocFiche, { type: "duo" }>;
  fp: number;
  corps?: number;
}) {
  const [largeurClair, largeurSombre] = largeursDuo(b, corps);
  const base = {
    borderRadius: mm(5),
    paddingVertical: mm(2.2),
    paddingHorizontal: mm(4),
  } as const;
  return (
    <View style={{ flexDirection: "row", gap: mm(4), marginHorizontal: mm(MARGE + fp) }}>
      <View style={{ ...base, width: mm(largeurClair), backgroundColor: C.miel }}>
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 12, color: C.encre }}>
          {txt(b.clair.titre)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontSize: corps,
            lineHeight: 1.2,
            marginTop: mm(0.8),
            color: C.encre,
          }}
        >
          {txt(b.clair.texte)}
        </Text>
        {b.clair.detail ? (
          <Text
            style={{
              fontFamily: F.sans,
              fontSize: Math.max(8.5, corps - 0.5),
              lineHeight: 1.3,
              marginTop: mm(1.2),
              color: C.encre,
            }}
          >
            {txt(b.clair.detail)}
          </Text>
        ) : null}
      </View>
      <View style={{ ...base, width: mm(largeurSombre), backgroundColor: C.mocha }}>
        <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 12, color: C.miel }}>
          {txt(b.sombre.titre)}
        </Text>
        <Text
          style={{
            fontFamily: F.sans,
            fontSize: corps,
            lineHeight: 1.2,
            marginTop: mm(0.8),
            color: C.ivoireClair,
          }}
        >
          {txt(b.sombre.texte)}
        </Text>
      </View>
    </View>
  );
}

/** S17 : le bandeau « Pour vous seul… » en tête de page (fond encre, 10,5 pt gras safran). */
export function Bandeau({ texte }: { texte: string }) {
  return (
    <View
      style={{
        width: mm(L),
        height: mm(HAUTEUR_BANDEAU),
        backgroundColor: C.encre,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 10.5, color: C.safran }}>
        {txt(texte)}
      </Text>
    </View>
  );
}
export const HAUTEUR_BANDEAU = 9; // mm

export function Bloc({ b, m, t, fp }: { b: BlocFiche; m: ModeleFiche; t: Theme; fp: number }) {
  if (b.type === "note") return <Note b={b} fp={fp} largeur={b.largeur ?? LARGEUR_BLOC} />;
  if (b.type === "lignes") return <Lignes b={b} fp={fp} largeur={LARGEUR_BLOC} marge={MARGE} />;
  if (b.type === "vedette") return <Vedette b={b} fp={fp} />;
  if (b.type === "garantie") return <Garantie b={b} m={m} fp={fp} />;
  if (b.type === "test") return <Test b={b} fp={fp} />;
  if (b.type === "vrai-faux") return <VraiFaux b={b} fp={fp} corps={t.corps} />;
  if (b.type === "pas") return <Pas b={b} fp={fp} />;
  if (b.type === "duo") return <Duo b={b} fp={fp} corps={t.corpsDuo} />;
  return <MiseEnAvant b={b} t={t} fp={fp} />;
}

export const ICONES = {
  tel: "M6.6 10.8a15.1 15.1 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25 11.4 11.4 0 0 0 3.6.57 1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.6a1 1 0 0 1-.25 1z",
  mail: "M3 6.5A1.5 1.5 0 0 1 4.5 5h15A1.5 1.5 0 0 1 21 6.5v11a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 17.5zm2 .9v.3l7 4.6 7-4.6v-.3zm14 2.7-7 4.6-7-4.6v7.4h14z",
} as const;

/** Pastille ronde de la couleur de la personne, avec une icône vectorielle (téléphone, e-mail). */
export function Pastille({ pastille, icone }: { pastille: string; icone: keyof typeof ICONES }) {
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

export const HAUTEUR_CONTACT = 47; // mm
/** Hauteur du pied, bord FINI (le fond perdu s'y ajoute) : deux lignes de 9 pt, ≥ 5 mm sous la dernière. */
export const HAUTEUR_PIED = 16; // mm

export function Contact({
  m,
  t,
  fp,
  l = L,
  marge = MARGE,
  hauteur = t.hauteurContact,
}: {
  m: ModeleFiche;
  t: Theme;
  fp: number;
  /** Largeur FINIE de la fiche, marge latérale, hauteur de la bande (mm) : A4 par défaut. */
  l?: number;
  marge?: number;
  hauteur?: number;
}) {
  // Sur le fond brique de S02, le titre reste blanc (contraste) ; sur mocha, il prend la couleur de la personne.
  const contactTitre = t.carteStyle !== "etapes" ? C.papier : m.couleurs.contactTitre;
  const W = mm(l + 2 * fp);
  const HH = mm(hauteur);
  const cote = geometrieQr(m.urlQr).cote;
  // A5 : la colonne du nom est plus étroite (≈ 93 mm) : le corps baisse avec la plus longue ligne du nom.
  const plusLongue = Math.max(...m.nomLignes.map((x) => x.length));
  let tailleNom = l < L ? (plusLongue <= 16 ? 20 : plusLongue <= 22 ? 16 : 13) : m.tailleNom;
  // Un nom coupé en deux lignes tient souvent sur UNE seule, à 14 pt au moins : on le garde entier plutôt
  // que de prendre 6 mm de plus (le nom très long ne doit jamais pousser l'e-mail sous le pied).
  let nomLignes = m.nomLignes;
  if (nomLignes.length > 1) {
    const colonne = l - 2 * marge - cote - 6;
    const entier = nomLignes.join(" ");
    const tenir = Math.floor((colonne * PT) / (entier.length * 0.6));
    if (tenir >= 14) {
      nomLignes = [entier];
      tailleNom = Math.min(tailleNom, tenir);
    }
  }
  // Fiche dense (S04) : bloc plus bas ; interlignes resserrés pour qu'un nom et un e-mail très longs tiennent.
  // Même régime quand le contenu, calculé, ne tient pas dans le bloc au pas normal (nom ET e-mail très longs).
  const hauteurNormale =
    4.5 +
    (15 * 1.4) / PT +
    1.2 +
    (nomLignes.length * tailleNom * 1.1) / PT +
    2 +
    (m.telephone ? 8.2 : 0) +
    Math.max(7, (m.email.lignes.length * m.email.taille * 1.4) / PT) +
    2 +
    (9 * 1.4) / PT;
  const dense = t.hauteurContact < HAUTEUR_CONTACT || hauteurNormale > hauteur - 1;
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
          cx={W - mm(19) - mm(fp)}
          cy={mm(11)}
          r={mm(35)}
          fill={t.contactDisque.couleur}
          fillOpacity={t.contactDisque.opacite}
          clipPath="url(#clipContact)"
        />
        <Circle
          cx={W * 0.62 + mm(22)}
          cy={HH - mm(6)}
          r={mm(21)}
          fill="none"
          stroke={C.miel}
          strokeOpacity={0.35}
          strokeWidth={mm(2.5)}
          clipPath="url(#clipContact)"
        />
      </Svg>
      <View
        style={{
          position: "absolute",
          left: mm(marge + fp),
          top: mm(dense ? 3.2 : 4.5),
          width: mm(l - 2 * marge - cote - 6),
        }}
      >
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: dense ? 13 : 15,
            color: contactTitre,
          }}
        >
          Votre contact
        </Text>
        <View style={{ marginTop: mm(dense ? 0.5 : 1.2) }}>
          {nomLignes.map((l, i) => (
            <Text
              key={i}
              style={{
                fontFamily: F.sans,
                fontWeight: GRAS,
                fontSize: tailleNom,
                color: C.papier,
                lineHeight: 1.1,
              }}
            >
              {txt(l)}
            </Text>
          ))}
        </View>
        <View style={{ marginTop: mm(dense ? 1 : 2) }}>
          {m.telephone ? (
            <View
              style={{
                flexDirection: "row",
                alignItems: "center",
                marginBottom: mm(dense ? 0.6 : 1.2),
              }}
            >
              <Pastille pastille={m.couleurs.pastille} icone="tel" />
              <Text style={{ fontFamily: F.sans, fontWeight: GRAS, fontSize: 12, color: C.papier }}>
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
                    fontWeight: GRAS,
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
        {/* Fond foncé : 9 pt gras au moins (SPEC § 4). */}
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 9,
            color: C.papier,
            marginTop: mm(dense ? 1 : 2),
          }}
        >
          {txt(m.mention)}
        </Text>
      </View>
      <View
        style={{
          position: "absolute",
          right: mm(marge + fp - 3),
          top: mm(dense ? 3.4 : 5),
          width: mm(cote),
          alignItems: "center",
        }}
      >
        <CodeQr url={m.urlQr} />
        <Text
          style={{
            fontFamily: F.sans,
            fontWeight: GRAS,
            fontSize: 9,
            color: C.papier,
            marginTop: mm(1.2),
            textAlign: "center",
          }}
        >
          {txt(m.libelleQr)}
        </Text>
      </View>
    </View>
  );
}

/** Le pied : le statut dit une fois (charte B20), qui fait quoi, la raison sociale. 9 pt gras sur fond foncé. */
export function Pied({
  t,
  fp,
  l = L,
  hauteur = HAUTEUR_PIED,
  apporteur = false,
}: {
  t: Theme;
  fp: number;
  l?: number;
  hauteur?: number;
  apporteur?: boolean;
}) {
  const style = { fontFamily: F.sans, fontWeight: GRAS, fontSize: 9, color: C.papier } as const;
  // Document pour l'apporteur seul : ni statut ni « qui fait quoi » (rien n'est remis à un client).
  if (apporteur)
    return (
      <View
        style={{
          width: mm(l),
          height: mm(hauteur),
          backgroundColor: t.pied,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={style}>Axion-IA.com · AXION IA SAS</Text>
      </View>
    );
  const centre = [style, { textAlign: "center" as const }];
  return (
    <View
      style={{
        width: mm(l + 2 * fp),
        height: mm(hauteur + fp),
        backgroundColor: t.pied,
        alignItems: "center",
        paddingTop: mm(2.4),
        paddingHorizontal: mm(l < L ? 5 : 0),
      }}
    >
      <Text style={centre}>{txt(PHRASE_STATUT)}</Text>
      <Text style={centre}>{txt(`${PHRASE_MISSION} · Axion-IA.com · AXION IA SAS`)}</Text>
    </View>
  );
}
