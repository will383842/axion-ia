/**
 * Charte v3, « prestige » — composants de l'attestation et du certificat (dessin accepté le
 * 30/12/2026, REFONTE-483). Devis et factures n'utilisent rien de ce fichier.
 *
 * Arches en dégradé, cadre double, cachet safran portant la durée, trait de feutre sous le nom,
 * cartes de résultat, pied au slogan, bandeaux SPÉCIMEN / ESSAI et filigranes. Les textes de pied
 * et d'avis sont repris mot pour mot de la charte v1. Fonctions PURES. NE PAS "use client".
 */

import React from "react";
import {
  Circle,
  Defs,
  Image,
  LinearGradient,
  Page,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { enregistrerPolicesV2 } from "../v2/polices";
import { lireLogo } from "../v2/logo";
import { CHARTE3_COULEURS as C, FIN_DE_DEGRADE } from "./couleurs";
import { mm } from "./typo";

enregistrerPolicesV2();

const SERIF = QUALIOPI_BRAND_FONTS.serif;
/** Ni l'adresse électronique ni le site ne se coupent d'un trait d'union. */
export const sansCesure = (mot: string): string[] => [mot];
/** Jetons `--color-pep-or`, `--color-pep-vert`, sans miroir TypeScript (parité : `prestige.spec.ts`). */
export const PEPS_PRESTIGE = { "pep-or": "#e5a419", "pep-vert": "#1c5b38" } as const;
const OR = PEPS_PRESTIGE["pep-or"];

// ============================================================
// Décor
// ============================================================

function arche(cx: number, base: number, w: number, h: number): string {
  const r = w / 2;
  return `M${cx - r} ${base}V${base - h + r}A${r} ${r} 0 0 1 ${cx + r} ${base - h + r}V${base}Z`;
}

const COUCHES: ReadonlyArray<readonly [number, number, string]> = [
  [66, 112, "pg1"],
  [53, 98, "pg2"],
  [40, 84, "pg3"],
  [27, 70, "pg4"],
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
    formes.push(<Circle key={`${cx}-s`} cx={cx} cy={base - 26 * e} r={9.5 * e} fill="url(#pso)" />);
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
      <LinearGradient id="pbr" x1="0" y1="0" x2="0.6" y2="1">
        <Stop offset="0" stopColor={C.briqueProfonde} />
        <Stop offset="0.55" stopColor={C.brique} />
        <Stop offset="1" stopColor={FIN_DE_DEGRADE} />
      </LinearGradient>
      <RadialGradient id="pso" cx="0.38" cy="0.36" r="0.68">
        <Stop offset="0" stopColor={C.jauneClair} />
        <Stop offset="0.38" stopColor={C.safran} />
        <Stop offset="1" stopColor={C.braise} />
      </RadialGradient>
      {degrade("pg1", C.prune, C.framboise)}
      {degrade("pg2", C.framboiseVif, C.framboise)}
      {degrade("pg3", C.mandarine, C.braise)}
      {degrade("pg4", C.pecheClaire, C.peche)}
    </Defs>
  );
}

function pleinePage(largeur: number, hauteur: number) {
  return {
    position: "absolute" as const,
    top: 0,
    left: 0,
    width: mm(largeur),
    height: mm(hauteur),
  };
}

/** Première page de l'attestation (A4 paysage) : aplat brique à droite, portail et double cadre. */
export function FondDiplome(): React.ReactElement {
  return (
    <View style={pleinePage(297, 210)}>
      <Svg width={mm(297)} height={mm(210)} viewBox="0 0 297 210">
        {defs()}
        <Path d="M211 0H297V210H211Z" fill="url(#pbr)" />
        {portail(254, 210, 1.08, true)}
        <Circle cx={225} cy={24} r={2.4} fill={C.safran} />
        <Path d="M279 39L285 40L284 46L278 45Z" fill={C.prune} stroke={C.clair} strokeWidth={0.7} />
        <Path
          d="M231 60l6 2-5 4z"
          fill={PEPS_PRESTIGE["pep-vert"]}
          stroke={C.clair}
          strokeWidth={0.7}
        />
        <Path d="M247 22q5-5 10 0t10 0" fill="none" stroke={C.clair} strokeWidth={1} />
        <Path d="M252 28q5-5 10 0t10 0" fill="none" stroke={C.safran} strokeWidth={1} />
        <Rect
          x={7}
          y={7}
          width={197}
          height={196}
          rx={5}
          fill="none"
          stroke={OR}
          strokeWidth={0.9}
        />
        <Rect
          x={9.4}
          y={9.4}
          width={192.2}
          height={191.2}
          rx={3.4}
          fill="none"
          stroke={C.brique}
          strokeWidth={0.3}
        />
      </Svg>
    </View>
  );
}

/** Bandeau de la page de détail (paysage). */
export function BandeauDetail(): React.ReactElement {
  return (
    <View style={pleinePage(297, 34)} fixed>
      <Svg width={mm(297)} height={mm(34)} viewBox="0 0 297 34">
        {defs()}
        <Path d="M0 0H297V34H0Z" fill="url(#pbr)" />
        {portail(268, 34, 0.26, false)}
        {portail(250, 34, 0.19, false)}
      </Svg>
    </View>
  );
}

/** Bandeau du certificat (portrait). */
export function BandeauCertificat({ hauteur }: { hauteur: number }): React.ReactElement {
  const e = hauteur / 58;
  return (
    <View style={pleinePage(210, hauteur)}>
      <Svg width={mm(210)} height={mm(hauteur)} viewBox={`0 0 210 ${hauteur}`}>
        {defs()}
        <Path d={`M0 0H210V${hauteur}H12A12 12 0 0 1 0 ${hauteur - 12}Z`} fill="url(#pbr)" />
        {portail(176, hauteur, 0.43 * e, true)}
        {portail(144, hauteur, 0.27 * e, false)}
      </Svg>
    </View>
  );
}

/** Deux portails posés en coin d'une carte peu remplie (charte D5) : le vide devient décor. */
export function ArchesDecor({ largeur }: { largeur: number }): React.ReactElement {
  return (
    <Svg width={mm(largeur)} height={mm(largeur * 0.55)} viewBox="0 0 60 33">
      {defs()}
      {portail(17, 33, 0.19, false)}
      {portail(42, 33, 0.29, true)}
    </Svg>
  );
}

// ============================================================
// Cachet, trait de feutre, logo, titres
// ============================================================

const ANNEAU = "Axion-IA.com  ·  Formation à l’intelligence artificielle  ·  ";

/** Largeur relative d'un caractère : espace l'anneau sans mesurer la police. */
function chasse(c: string): number {
  if (" .·’'".includes(c)) return 0.45;
  if ("ilI:j".includes(c)) return 0.5;
  if ("frt-".includes(c)) return 0.7;
  if ("mMwW".includes(c)) return 1.5;
  if (c === c.toUpperCase() && c !== c.toLowerCase()) return 1.15;
  return 1;
}

/** Cachet safran portant la durée (rayon et centre en mm de la page). */
export function Cachet({
  cx,
  cy,
  r,
  gros,
  petit,
}: {
  cx: number;
  cy: number;
  r: number;
  gros: string;
  petit: string;
}): React.ReactElement {
  const points = Array.from({ length: 72 }, (_, i) => {
    const a = (Math.PI * i) / 36;
    const q = r * (i % 2 === 0 ? 1 : 0.945);
    return `${(r + q * Math.cos(a)).toFixed(2)} ${(r + q * Math.sin(a)).toFixed(2)}`;
  });
  const lettres = [...ANNEAU];
  const total = lettres.reduce((s, c) => s + chasse(c), 0);
  let parcouru = 0;
  const anneau = lettres.map((c, i) => {
    // Départ à 9 h, sens horaire, puis le tout est incliné de 9°.
    const angle = -180 + ((parcouru + chasse(c) / 2) / total) * 360 - 9;
    parcouru += chasse(c);
    const rad = (angle * Math.PI) / 180;
    const x = r + r * 0.73 * Math.cos(rad);
    const y = r + r * 0.73 * Math.sin(rad);
    return (
      <View
        key={i}
        style={{
          position: "absolute",
          left: mm(x) - 6,
          top: mm(y) - 6,
          width: 12,
          height: 12,
          transform: `rotate(${(angle + 90).toFixed(1)}deg)`,
        }}
      >
        <Text
          style={{
            fontSize: 8,
            fontWeight: 700,
            lineHeight: 1.3,
            textAlign: "center",
            color: C.texte,
          }}
        >
          {c}
        </Text>
      </View>
    );
  });
  return (
    <View
      style={{
        position: "absolute",
        left: mm(cx - r),
        top: mm(cy - r),
        width: mm(2 * r),
        height: mm(2 * r),
      }}
    >
      <Svg width={mm(2 * r)} height={mm(2 * r)} viewBox={`0 0 ${2 * r} ${2 * r}`}>
        <Path d={`M${points.join("L")}Z`} fill={C.safran} stroke={C.clair} strokeWidth={0.7} />
        <Circle cx={r} cy={r} r={r * 0.86} fill="none" stroke={C.texte} strokeWidth={0.25} />
        <Circle cx={r} cy={r} r={r * 0.6} fill="none" stroke={C.texte} strokeWidth={0.25} />
      </Svg>
      {anneau}
      <View style={{ position: "absolute", left: 0, right: 0, top: mm(r) - 22 }}>
        <Text
          style={{
            fontSize: gros.length > 6 ? 20 : 27,
            fontWeight: 800,
            letterSpacing: -0.8,
            lineHeight: 1.15,
            textAlign: "center",
            color: C.texte,
          }}
        >
          {gros}
        </Text>
        <Text
          style={{
            fontSize: 9,
            fontWeight: 700,
            lineHeight: 1.3,
            textAlign: "center",
            color: C.texte,
          }}
        >
          {petit}
        </Text>
      </View>
    </View>
  );
}

/** Trait de feutre (charte D2), de la largeur donnée en points. */
export function TraitFeutre({ largeur }: { largeur: number }): React.ReactElement {
  return (
    <Svg width={largeur} height={mm(3)} viewBox="0 0 300 12" preserveAspectRatio="none">
      <Path
        d="M3 8C45 2 78 3 112 7S190 11 224 5s52-2 73 1"
        fill="none"
        stroke={C.braise}
        strokeWidth={4}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Nom du bénéficiaire en très grand, souligné. Le corps diminue avec la longueur, pour qu'un nom
 * long tienne en une ou deux lignes dans `largeurMax` (points).
 */
export function NomEnVedette({
  nom,
  corps,
  largeurMax,
}: {
  nom: string;
  corps: number;
  largeurMax: number;
}): React.ReactElement {
  const largeurA = (c: number) => nom.length * c * 0.55;
  const ajuste = Math.max(22, Math.min(corps, Math.floor(largeurMax / (nom.length * 0.55))));
  const taille = largeurA(ajuste) > largeurMax ? Math.min(corps * 0.66, 34) : ajuste;
  const trait = Math.min(largeurMax, Math.max(120, largeurA(taille)));
  return (
    <View style={{ maxWidth: largeurMax }}>
      <Text
        hyphenationCallback={sansCesure}
        style={{
          fontSize: taille,
          fontWeight: 800,
          letterSpacing: -taille * 0.03,
          lineHeight: 1.12,
          color: C.brique,
        }}
      >
        {nom}
      </Text>
      <TraitFeutre largeur={trait} />
    </View>
  );
}

/** Logo officiel (cartouche blanc), jamais redessiné ; texte de secours si le fichier manque. */
export function LogoPrestige({ largeur = 32 }: { largeur?: number }): React.ReactElement {
  const logo = lireLogo("clair");
  if (!logo) {
    return <Text style={{ fontSize: 18, fontWeight: 800, color: C.texte }}>Axion-IA.com</Text>;
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
    <Image src={logo.src} style={{ width: mm(largeur), height: mm(largeur) / logo.proportion }} />
  );
}

/** Grand titre : « Attestation de fin de » + mot en Fraunces italique. */
export function GrandTitre({
  docTitle,
  mot,
  corps,
  clair = false,
}: {
  /** Titre de la pièce, imprimé tel quel. */
  docTitle: string;
  /** Le mot du titre posé en Fraunces italique. */
  mot: string;
  corps: number;
  clair?: boolean;
}): React.ReactElement {
  return (
    <Text
      hyphenationCallback={sansCesure}
      style={{
        fontSize: corps,
        fontWeight: 800,
        letterSpacing: -corps * 0.03,
        lineHeight: 1.15,
        color: clair ? C.clair : C.texte,
      }}
    >
      {docTitle.slice(0, docTitle.indexOf(mot))}
      <Text
        style={{
          fontFamily: SERIF,
          fontStyle: "italic",
          fontWeight: 400,
          letterSpacing: 0,
          color: clair ? C.jauneClair : C.brique,
        }}
      >
        {mot}
      </Text>
      {docTitle.slice(docTitle.indexOf(mot) + mot.length)}
    </Text>
  );
}

// ============================================================
// Cartes, champs, vérification, signature
// ============================================================

export type TeinteCarte = "blanche" | "peche" | "rose" | "safran" | "framboise";

const TEINTES: Readonly<Record<TeinteCarte, { fond: string; texte: string }>> = {
  blanche: { fond: C.papier, texte: C.texte },
  peche: { fond: C.pecheClaire, texte: C.texte },
  rose: { fond: C.rose, texte: C.texte },
  safran: { fond: C.safran, texte: C.texte },
  framboise: { fond: C.framboise, texte: C.papier },
};

export function CartePrestige({
  titre,
  teinte = "blanche",
  style,
  children,
}: {
  titre?: string;
  teinte?: TeinteCarte;
  style?: object;
  children?: React.ReactNode;
}): React.ReactElement {
  const t = TEINTES[teinte];
  return (
    <View
      style={{
        backgroundColor: t.fond,
        borderWidth: 0.85,
        borderColor: teinte === "blanche" ? C.filet : t.fond,
        borderRadius: mm(4.5),
        paddingVertical: mm(3),
        paddingHorizontal: mm(5),
        ...style,
      }}
    >
      {titre ? (
        <Text
          style={{
            fontSize: 12.5,
            fontWeight: 800,
            letterSpacing: -0.3,
            lineHeight: 1.2,
            marginBottom: mm(1),
            color: t.texte,
          }}
        >
          {titre}
        </Text>
      ) : null}
      {children}
    </View>
  );
}

/** Libellé au-dessus de sa valeur. */
export function Champ({
  libelle,
  valeur,
  largeur = "100%",
  corps = 10.5,
}: {
  libelle: string;
  valeur: string;
  largeur?: string;
  corps?: number;
}): React.ReactElement {
  return (
    <View style={{ width: largeur, paddingRight: mm(3), marginBottom: mm(0.6) }}>
      <Text style={{ fontSize: 8.5, fontWeight: 700, color: C.doux, lineHeight: 1.2 }}>
        {libelle}
      </Text>
      <Text
        hyphenationCallback={sansCesure}
        style={{ fontSize: corps, fontWeight: 700, color: C.texte, lineHeight: 1.22 }}
      >
        {valeur}
      </Text>
    </View>
  );
}

/** Une compétence, précédée d'une coche dessinée. */
export function Coche({
  texte,
  corps,
  interligne = 1.3,
  ecart = 1.6,
}: {
  texte: string;
  corps: number;
  interligne?: number;
  /** Espace sous la compétence, en mm. */
  ecart?: number;
}): React.ReactElement {
  return (
    <View style={{ flexDirection: "row", marginBottom: mm(ecart) }} wrap={false}>
      <Svg width={mm(5)} height={mm(5)} viewBox="0 0 20 20">
        <Circle cx={10} cy={10} r={10} fill={PEPS_PRESTIGE["pep-vert"]} />
        <Path d="M5.5 10.4l3 3 6-6.4" fill="none" stroke={C.papier} strokeWidth={2.2} />
      </Svg>
      <Text
        style={{
          flex: 1,
          marginLeft: mm(3),
          fontSize: corps,
          fontWeight: 700,
          lineHeight: interligne,
          color: C.texte,
        }}
      >
        {texte}
      </Text>
    </View>
  );
}

/**
 * Le jeton réel (64 caractères hexadécimaux, `makeQrToken`) n'offre aucune coupure : on le découpe
 * nous-mêmes, une ligne = un `Text`. Aucun trait d'union, aucun caractère changé. 30 caractères à
 * 8 pt tiennent dans le bloc le plus étroit même au pire cas (que des « 0 »).
 */
export const CARACTERES_PAR_LIGNE = 30;

export function couperEnLignes(texte: string): string[] {
  const lignes: string[] = [];
  let reste = texte;
  while (reste.length > CARACTERES_PAR_LIGNE) {
    // On coupe après le dernier « / » de la ligne (adresse lisible) si cela n'ajoute aucune ligne.
    const apresBarre = reste.lastIndexOf("/", CARACTERES_PAR_LIGNE - 1) + 1;
    const garde =
      apresBarre > 0 &&
      Math.ceil((reste.length - apresBarre) / CARACTERES_PAR_LIGNE) <
        Math.ceil(reste.length / CARACTERES_PAR_LIGNE);
    const fin = garde ? apresBarre : CARACTERES_PAR_LIGNE;
    lignes.push(reste.slice(0, fin));
    reste = reste.slice(fin);
  }
  return [...lignes, reste];
}

/** QR (si fourni), jeton, adresse et phrase d'explication. */
export function Verification({
  qrDataUrl,
  qrToken,
  url,
  explication,
  largeur,
}: {
  qrDataUrl?: string | undefined;
  qrToken: string;
  url: string;
  explication: string;
  largeur: number;
}): React.ReactElement {
  const petit = { fontSize: 8, lineHeight: 1.35, color: C.doux };
  // Interligne des lignes coupées, resserré pour que le bloc ne gagne pas de hauteur inutile.
  const coupee = { ...petit, lineHeight: 1.15 };
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", width: mm(largeur) }} wrap={false}>
      {qrDataUrl ? (
        // eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer n'a pas d'attribut alt
        <Image src={qrDataUrl} style={{ width: mm(21), height: mm(21), marginRight: mm(3) }} />
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 9, fontWeight: 800, lineHeight: 1.3, color: C.texte }}>
          Vérification d&apos;authenticité
        </Text>
        {couperEnLignes(`Token : ${qrToken}`).map((ligne, i) => (
          <Text key={`jeton-${i}`} hyphenationCallback={sansCesure} style={coupee}>
            {ligne}
          </Text>
        ))}
        {couperEnLignes(url).map((ligne, i) => (
          <Text
            key={`url-${i}`}
            hyphenationCallback={sansCesure}
            style={[coupee, { color: C.briqueProfonde }]}
          >
            {ligne}
          </Text>
        ))}
        <Text style={petit}>{explication}</Text>
      </View>
    </View>
  );
}

/** Ligne de signature (vide : aucune image de signature) et cadre du cachet. */
export function Signature({
  faitA,
  signataire,
  largeurSignature,
  largeurCachet,
  serre = false,
  titre,
}: {
  titre?: string;
  faitA: string;
  signataire: string;
  largeurSignature: number;
  largeurCachet: number;
  serre?: boolean;
}): React.ReactElement {
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end" }} wrap={false}>
      <View style={{ width: mm(largeurSignature) }}>
        {titre ? (
          <Text style={{ fontSize: 9.5, fontWeight: 800, lineHeight: 1.35, color: C.texte }}>
            {titre}
          </Text>
        ) : null}
        <Text
          hyphenationCallback={sansCesure}
          style={{ fontSize: 9, lineHeight: 1.35, color: C.doux, marginBottom: mm(serre ? 5 : 8) }}
        >
          {faitA}
        </Text>
        <View style={{ borderTopWidth: 1, borderTopColor: C.texte, paddingTop: mm(1.4) }}>
          <Text
            hyphenationCallback={sansCesure}
            style={{ fontSize: 9.5, fontWeight: 700, lineHeight: 1.3, color: C.texte }}
          >
            {signataire}
          </Text>
        </View>
      </View>
      <View
        style={{
          width: mm(largeurCachet),
          height: mm(serre ? 17 : 20),
          marginLeft: mm(4),
          borderWidth: 0.85,
          borderStyle: "dashed",
          borderColor: C.brique,
          borderRadius: mm(3),
          padding: mm(2),
        }}
      >
        <Text
          hyphenationCallback={sansCesure}
          style={{ fontSize: 8, lineHeight: 1.3, color: C.doux }}
        >
          Cachet de l&apos;organisme
        </Text>
      </View>
    </View>
  );
}

// ============================================================
// Page : bandeaux d'état, filigranes, pied
// ============================================================

function joindre(parts: Array<string | null | undefined>, sep: string): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);
}

/** Lignes d'identification, mot pour mot celles du pied de la charte v1. */
function lignesIdentite(identite: OrganismeIdentite): string[] {
  return [
    joindre([identite.raisonSociale || "Axion-IA SAS", identite.adresseSiege], " — "),
    joindre(
      [
        identite.siret ? `SIRET ${identite.siret}` : "",
        identite.nda
          ? `NDA ${identite.nda}`
          : "Déclaration d'activité non encore enregistrée (art. L.6351-1 C. trav.)",
        identite.qualiopi ? `Qualiopi ${identite.qualiopi}` : "",
      ],
      "  ·  ",
    ),
    joindre([identite.email, identite.telephone, identite.site], "  ·  "),
  ].filter((l) => l !== "");
}

/**
 * Nombre de lignes qu'un texte occupera, estimé par excès (chasse moyenne de Manrope, un peu plus
 * large pour les capitales). Sert à réserver la place AVANT le rendu : react-pdf ne mesure pas.
 */
export function lignesEstimees(
  texte: string,
  largeur: number,
  corps: number,
  chasseMoyenne = 0.55,
): number {
  const capitales = texte.replace(/[^\p{Lu}]/gu, "").length / Math.max(1, texte.length);
  const parLigne = Math.max(1, Math.floor(largeur / (corps * (chasseMoyenne + 0.13 * capitales))));
  return Math.max(1, Math.ceil(texte.length / parLigne));
}

/** Hauteur du pied (points), filet compris, pour des marges latérales données en mm. */
export function hauteurPied(
  identite: OrganismeIdentite,
  largeurMm: number,
  compact = false,
): number {
  const largeur = mm(largeurMm) - 70; // numéro de page et son écart
  const lignes = compact ? [lignesIdentite(identite).join(" · ")] : lignesIdentite(identite);
  const n = lignes.reduce((s, l) => s + lignesEstimees(l, largeur, 8, 0.5), 0);
  return mm(1.4) + 0.85 + 8 * 1.35 + n * 8 * 1.3;
}

export function PiedPrestige({
  identite,
  gauche,
  droite,
  bas,
  compact = false,
}: {
  identite: OrganismeIdentite;
  gauche: number;
  droite: number;
  bas: number;
  /** Les lignes d'identification à la suite, pour le diplôme où la hauteur est comptée. */
  compact?: boolean;
}): React.ReactElement {
  return (
    <View
      style={{
        position: "absolute",
        left: mm(gauche),
        right: mm(droite),
        bottom: mm(bas),
        flexDirection: "row",
        alignItems: "flex-end",
        borderTopWidth: 0.85,
        borderTopColor: C.filet,
        paddingTop: mm(1.4),
      }}
      fixed
    >
      <View style={{ flex: 1, paddingRight: 8 }}>
        <Text style={{ fontSize: 8, fontWeight: 800, lineHeight: 1.35, color: C.brique }}>
          {SLOGAN_AXION_COURT}
        </Text>
        {(compact
          ? [joindre(lignesIdentite(identite), " · ").replace(/ {2}· {2}/g, " · ")]
          : lignesIdentite(identite)
        ).map((l, i) => (
          <Text
            key={i}
            hyphenationCallback={sansCesure}
            style={{ fontSize: 8, lineHeight: 1.3, color: C.doux }}
          >
            {l}
          </Text>
        ))}
      </View>
      {/* `lineHeight: 0` est VOULU : un `<Text render>` à interligne non nul disparaît. */}
      <Text
        style={{
          width: 62,
          textAlign: "right",
          fontSize: 8,
          fontWeight: 800,
          lineHeight: 0,
          paddingBottom: 3,
          color: C.texte,
        }}
        render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
        fixed
      />
    </View>
  );
}

export interface EtatPiece {
  docNumber: string;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
}

function Avis({ titre, texte }: { titre: string; texte: string }): React.ReactElement {
  return (
    <View
      style={{
        backgroundColor: C.pecheClaire,
        borderWidth: 0.85,
        borderColor: C.brique,
        borderRadius: mm(3),
        paddingVertical: 3,
        paddingHorizontal: 8,
        marginBottom: mm(1.5),
      }}
    >
      <Text style={{ fontSize: 9, fontWeight: 800, lineHeight: 1.3, color: C.briqueProfonde }}>
        {titre}
      </Text>
      <Text style={{ fontSize: 8, lineHeight: 1.3, color: C.texte }}>{texte}</Text>
    </View>
  );
}

/** Bandeaux SPÉCIMEN et ESSAI (dans le flux). */
export function AvisEtat({
  docNumber,
  estSpecimen = false,
  specimenMotif,
}: EtatPiece): React.ReactElement {
  return (
    <>
      {estSpecimen ? (
        <Avis
          titre="SPÉCIMEN — sans valeur juridique"
          texte={
            specimenMotif ??
            "Identité de l'organisme incomplète : ce document ne peut pas être remis à un client ou un auditeur."
          }
        />
      ) : null}
      {docNumber.includes(SEGMENT_ESSAI) ? (
        <Avis
          titre="ESSAI — pièce sans valeur"
          texte="Pièce d'une session d'essai interne : numéro hors suite légale, jamais remise à un client ou un auditeur comme pièce réelle."
        />
      ) : null}
    </>
  );
}

function Filigrane({ mot }: { mot: string }): React.ReactElement {
  return (
    <Text
      style={{
        position: "absolute",
        top: "42%",
        left: 0,
        right: 0,
        textAlign: "center",
        fontSize: 80,
        fontWeight: 800,
        color: C.doux,
        opacity: 0.16,
        transform: "rotate(-24deg)",
      }}
      fixed
    >
      {mot}
    </Text>
  );
}

/** Page ivoire : filigranes ESSAI, COPIE, SPÉCIMEN posés par-dessus le contenu. */
export function PagePrestige({
  paysage = false,
  etat,
  style,
  children,
}: {
  paysage?: boolean;
  etat: EtatPiece;
  style?: object;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Page
      size="A4"
      orientation={paysage ? "landscape" : "portrait"}
      style={{
        backgroundColor: C.fond,
        color: C.texte,
        fontFamily: QUALIOPI_BRAND_FONTS.sans,
        fontSize: 10.5,
        ...style,
      }}
    >
      {children}
      {etat.docNumber.includes(SEGMENT_ESSAI) ? <Filigrane mot="ESSAI" /> : null}
      {etat.estCopie === true ? <Filigrane mot="COPIE" /> : null}
      {etat.estSpecimen === true ? <Filigrane mot="SPÉCIMEN" /> : null}
    </Page>
  );
}
