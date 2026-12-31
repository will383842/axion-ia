/**
 * Charte v3, « formation » — composants de la convocation, du programme, du livret d'accueil, du
 * questionnaire de satisfaction et de la grille d'évaluation (maquettes acceptées le 30/12/2026,
 * REFONTE-493). Devis, factures, avoirs, attestations et certificat n'utilisent rien d'ici.
 *
 * Bandeau brique en dégradé avec portails et slogan sur la première page, en-tête réduit ensuite,
 * cartes, pastilles numérotées, pied d'identité. Les textes de pied, d'avis et de filigrane sont
 * repris mot pour mot de la charte v1. Ni bleu, ni ombre. Fonctions PURES. NE PAS "use client".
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
  StyleSheet,
  Svg,
  Text,
  View,
} from "@react-pdf/renderer";
import type { Styles } from "@react-pdf/renderer";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { QUALIOPI_BRAND_FONTS } from "@/server/qualiopi/brand/brand-tokens";
import { enregistrerPolicesV2 } from "../v2/polices";
import { lireLogo } from "../v2/logo";
import { CHARTE3_COULEURS as C, FIN_DE_DEGRADE } from "./couleurs";
import { mm } from "./typo";
import { collectPdfText } from "../../collect-pdf-text";

enregistrerPolicesV2();

const SERIF = QUALIOPI_BRAND_FONTS.serif;
type Style = Styles[string];
/** Jeton `--color-pep-vert`, sans miroir TypeScript (parité : `formation.spec.ts`). */
export const PEP_VERT = "#1c5b38";

/**
 * REFONTE-506 : au-delà de ce poids de texte, un bloc n'est plus insécable. Un bloc insécable plus
 * haut que la page superpose ses textes. Mesuré (essai `formation-textes-longs-506`) : 800 signes
 * tiennent même dans une colonne du tiers de la page, avec marge.
 */
export const SEUIL_INSECABLE = 800;

/** Longueur du texte, un retour à la ligne comptant pour une ligne perdue. */
export function court(contenu: React.ReactNode | string): boolean {
  const texte = typeof contenu === "string" ? contenu : collectPdfText(contenu);
  return texte.length + 60 * (texte.split("\n").length - 1) <= SEUIL_INSECABLE;
}

/** Ni mot, ni adresse ne se coupe d'un trait d'union. */
export const sansCesure = (mot: string): string[] => [mot];

/**
 * Adresse ou lien plus large que sa case : points de coupure APRÈS un séparateur (ou tous les douze
 * caractères), sans trait d'union ajouté — le morceau vide est lu par react-pdf comme un espace de
 * largeur nulle. Un mot ordinaire n'est jamais coupé.
 */
export function coupeLesLiens(mot: string): string[] {
  if (mot.length <= 18 || !/[@/]/.test(mot)) return [mot];
  const morceaux = mot.match(/[^/@.?&=_%-]{1,12}[/@.?&=_%-]*|[/@.?&=_%-]+/g) ?? [mot];
  return morceaux.flatMap((m, i) => (i === 0 ? [m] : ["", m]));
}

/** Slogan sur deux lignes dans les grands en-têtes : la coupe suit la première phrase. */
const SLOGAN_DEUX_LIGNES = SLOGAN_AXION_COURT.replace(". ", ".\n");

const MARGE = mm(16);
const LARGEUR = 210;
/** Haut du contenu des pages à en-tête réduit. */
const HAUT_SUITE = 90;
const BAS_RESERVE = 66;

export const styles = StyleSheet.create({
  page: {
    paddingTop: HAUT_SUITE,
    paddingHorizontal: MARGE,
    paddingBottom: BAS_RESERVE,
    fontFamily: QUALIOPI_BRAND_FONTS.sans,
    fontSize: 10.5,
    lineHeight: 1.4,
    color: C.texte,
    backgroundColor: C.fond,
  },
  texte: { fontSize: 10.5, lineHeight: 1.45, color: C.texte, marginBottom: 3 },
  gras: { fontWeight: 800 },
  note: { fontSize: 8.5, lineHeight: 1.4, color: C.doux, marginTop: 4 },
  libelle: { fontSize: 8.5, lineHeight: 1.3, color: C.doux, fontWeight: 700 },
  valeur: { fontSize: 11, lineHeight: 1.35, color: C.texte, fontWeight: 800 },
  valeurManquante: { fontSize: 11, lineHeight: 1.35, color: C.briqueProfonde, fontStyle: "italic" },
  carte: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: mm(5),
    paddingVertical: mm(3),
    paddingHorizontal: mm(6),
    marginBottom: mm(3),
  },
  carteTitre: {
    fontSize: 13,
    lineHeight: 1.25,
    fontWeight: 800,
    letterSpacing: -0.2,
    color: C.texte,
    marginBottom: mm(1.5),
  },
  accent: {
    fontFamily: SERIF,
    fontStyle: "italic",
    fontWeight: 400,
    letterSpacing: 0,
    color: C.brique,
  },
  pied: {
    position: "absolute",
    bottom: mm(6),
    left: MARGE,
    right: MARGE,
    borderTopWidth: 0.85,
    borderTopColor: C.filet,
    paddingTop: mm(1.5),
  },
  piedRangee: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end" },
  piedLigne: { fontSize: 8, color: C.doux, lineHeight: 1.35 },
  // ⚠️ `lineHeight: 0` est VOULU : un `<Text render>` à interligne non nul disparaît (react-pdf 4).
  piedPage: {
    width: 168,
    textAlign: "right",
    fontSize: 8,
    fontWeight: 800,
    color: C.texte,
    lineHeight: 0,
    paddingBottom: 3,
  },
  filigrane: {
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
  },
  avis: {
    backgroundColor: C.pecheClaire,
    borderWidth: 0.85,
    borderColor: C.brique,
    borderRadius: mm(4),
    paddingVertical: 6,
    paddingHorizontal: 10,
    marginBottom: 8,
  },
  avisTitre: { fontSize: 9.5, fontWeight: 800, color: C.briqueProfonde },
  avisTexte: { fontSize: 9, color: C.texte },
});

// ============================================================
// Texte, listes, cartes
// ============================================================

export function T({
  style,
  children,
  minPresenceAhead,
  coupure = sansCesure,
}: {
  style?: Style | Style[];
  children?: React.ReactNode;
  minPresenceAhead?: number;
  coupure?: (mot: string) => string[];
}): React.ReactElement {
  return (
    <Text
      hyphenationCallback={coupure}
      style={style ?? styles.texte}
      {...(minPresenceAhead !== undefined ? { minPresenceAhead } : {})}
    >
      {children}
    </Text>
  );
}

export type Teinte = "blanc" | "peche" | "rose" | "anis" | "safran" | "safranClair";

const TEINTES: Record<Teinte, string> = {
  blanc: C.papier,
  peche: C.pecheClaire,
  rose: C.rose,
  anis: C.anis,
  safran: C.safran,
  safranClair: "#fdeccd",
};

export function Carte({
  titre,
  teinte = "blanc",
  insecable = true,
  style,
  children,
}: {
  titre?: React.ReactNode;
  teinte?: Teinte;
  insecable?: boolean;
  style?: Style;
  children?: React.ReactNode;
}): React.ReactElement {
  const fond = TEINTES[teinte];
  return (
    <View
      style={[
        styles.carte,
        { backgroundColor: fond, borderColor: teinte === "blanc" ? C.filet : fond },
        style ?? {},
      ]}
      wrap={!insecable || !court(children)}
    >
      {titre ? (
        <T style={styles.carteTitre} minPresenceAhead={40}>
          {titre}
        </T>
      ) : null}
      {children}
    </View>
  );
}

/** Libellé au-dessus de la valeur ; `manquant` : valeur obligatoire absente, dite en clair. */
export function Champ({
  libelle,
  valeur,
  obligatoire = false,
  style,
}: {
  libelle: string;
  valeur: string;
  obligatoire?: boolean;
  style?: Style;
}): React.ReactElement {
  const manquant = obligatoire && (!valeur || !valeur.trim() || valeur.trim() === "—");
  return (
    <View style={[{ marginBottom: 6 }, style ?? {}]}>
      <T style={styles.libelle}>{libelle}</T>
      <T style={manquant ? styles.valeurManquante : styles.valeur} coupure={coupeLesLiens}>
        {manquant ? "Non renseigné" : valeur}
      </T>
    </View>
  );
}

/**
 * Champs en colonnes égales ; chaque rangée reste entière. Une rangée au texte long s'empile et se
 * coupe : react-pdf superpose une rangée en colonnes qui déborde de la page.
 */
export function Grille({
  colonnes = 3,
  children,
}: {
  colonnes?: number;
  children: React.ReactNode;
}): React.ReactElement {
  const elements = React.Children.toArray(children);
  const rangees: React.ReactNode[][] = [];
  for (let i = 0; i < elements.length; i += colonnes) rangees.push(elements.slice(i, i + colonnes));
  return (
    <View>
      {rangees.map((r, i) => (
        <View
          key={i}
          style={{ flexDirection: court(r) ? "row" : "column", columnGap: mm(4) }}
          wrap={!court(r)}
        >
          {Array.from({ length: colonnes }, (_, j) => (
            <View key={j} style={court(r) ? { flex: 1 } : {}}>
              {r[j] ?? null}
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

export function Puces({
  items,
  couleur = C.braise,
  style,
}: {
  items: readonly string[];
  couleur?: string;
  style?: Style;
}): React.ReactElement {
  return (
    <View>
      {items.map((item, i) => (
        <View key={i} style={{ flexDirection: "row", marginBottom: 2 }} wrap={!court(item)}>
          <View
            style={{
              width: 4.5,
              height: 4.5,
              borderRadius: 2.25,
              backgroundColor: couleur,
              marginTop: 5.5,
              marginRight: 8,
            }}
          />
          <T style={[styles.texte, style ?? {}, { flex: 1, marginBottom: 0 }]}>{item}</T>
        </View>
      ))}
    </View>
  );
}

export function Coche({ fond = C.brique, taille = 13 }: { fond?: string; taille?: number }) {
  return (
    <Svg width={taille} height={taille} viewBox="0 0 20 20">
      <Circle cx={10} cy={10} r={10} fill={fond} />
      <Path
        d="M5.5 10.5l3 3 6-6.5"
        fill="none"
        stroke={C.papier}
        strokeWidth={2.2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function Coches({
  items,
  colonnes = 1,
  fond,
}: {
  items: readonly string[];
  colonnes?: number;
  fond?: string;
}): React.ReactElement {
  return (
    <Grille colonnes={colonnes}>
      {items.map((item, i) => (
        <View key={i} style={{ flexDirection: "row", marginBottom: 4 }}>
          <Coche {...(fond !== undefined ? { fond } : {})} />
          <T style={[styles.valeur, { flex: 1, marginLeft: 8, fontSize: 10.5 }]}>{item}</T>
        </View>
      ))}
    </Grille>
  );
}

/** Pastille (numéro ou lettre) et titre de section, avec un mot facultatif en Fraunces. */
export function TitreSection({
  pastille,
  debut,
  mot,
  fond = C.brique,
  droite,
  petit = false,
  presence = 70,
}: {
  pastille?: string;
  debut: string;
  mot?: string;
  fond?: string;
  droite?: string;
  petit?: boolean;
  /** Place exigée sous le titre : un titre ne reste pas seul en bas de page. */
  presence?: number;
}): React.ReactElement {
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", marginBottom: mm(2) }}
      wrap={false}
      minPresenceAhead={presence}
    >
      {pastille !== undefined ? (
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 11,
            backgroundColor: fond,
            alignItems: "center",
            justifyContent: "center",
            marginRight: 8,
          }}
        >
          <Text style={{ fontSize: 10, fontWeight: 800, color: C.papier, lineHeight: 1.2 }}>
            {pastille}
          </Text>
        </View>
      ) : null}
      <T
        style={{
          flex: 1,
          fontSize: petit ? 13 : 16,
          lineHeight: 1.25,
          fontWeight: 800,
          letterSpacing: -0.3,
          color: C.texte,
        }}
      >
        {mot === undefined
          ? debut
          : `${debut}${debut.endsWith("’") || debut.endsWith("'") ? "" : " "}`}
        {mot === undefined ? null : <Text style={styles.accent}>{mot}</Text>}
      </T>
      {droite !== undefined ? <T style={[styles.libelle, { marginLeft: 8 }]}>{droite}</T> : null}
    </View>
  );
}

/** Trait de feutre sous un nom ou un intitulé. */
export function TraitFeutre({ largeur = 62 }: { largeur?: number }): React.ReactElement {
  return (
    <Svg width={mm(largeur)} height={6} viewBox="0 0 100 6" preserveAspectRatio="none">
      <Path
        d="M1 4C25 1 45 5.5 70 3.5S90 2 99 3.5"
        fill="none"
        stroke={C.braise}
        strokeWidth={1.6}
        strokeLinecap="round"
      />
    </Svg>
  );
}

// ============================================================
// Décor
// ============================================================

function arche(cx: number, base: number, w: number, h: number): string {
  const r = w / 2;
  return `M${cx - r} ${base}V${base - h + r}A${r} ${r} 0 0 1 ${cx + r} ${base - h + r}V${base}Z`;
}

const COUCHES: ReadonlyArray<readonly [number, number, string]> = [
  [66, 112, "fg1"],
  [53, 98, "fg2"],
  [40, 84, "fg3"],
  [27, 70, "fg4"],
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
    formes.push(<Circle key={`${cx}-s`} cx={cx} cy={base - 26 * e} r={9.5 * e} fill="url(#fso)" />);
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
      <LinearGradient id="fbr" x1="0" y1="0" x2="0.6" y2="1">
        <Stop offset="0" stopColor={C.briqueProfonde} />
        <Stop offset="0.55" stopColor={C.brique} />
        <Stop offset="1" stopColor={FIN_DE_DEGRADE} />
      </LinearGradient>
      <RadialGradient id="fso" cx="0.38" cy="0.36" r="0.68">
        <Stop offset="0" stopColor={C.jauneClair} />
        <Stop offset="0.38" stopColor={C.safran} />
        <Stop offset="1" stopColor={C.braise} />
      </RadialGradient>
      {degrade("fg1", C.prune, C.framboise)}
      {degrade("fg2", C.framboiseVif, C.framboise)}
      {degrade("fg3", C.mandarine, C.braise)}
      {degrade("fg4", C.pecheClaire, C.peche)}
    </Defs>
  );
}

/** Petit portail posé dans le coin d'une carte. */
export function PortailDecor({ hauteur = 16 }: { hauteur?: number }): React.ReactElement {
  return (
    <Svg width={mm(hauteur * 0.6)} height={mm(hauteur)} viewBox="0 0 30 50">
      {defs()}
      {portail(15, 50, 0.44, true)}
    </Svg>
  );
}

/** Aplat brique à portails, sans texte : comble le bas d'une page quand le contenu est court. */
export function AplatDecor({ hauteur = 40 }: { hauteur?: number }): React.ReactElement {
  const largeur = LARGEUR - 32;
  return (
    <View style={{ marginTop: mm(3), height: mm(hauteur) }} wrap={false}>
      <Svg width={mm(largeur)} height={mm(hauteur)} viewBox={`0 0 ${largeur} ${hauteur}`}>
        {defs()}
        <Rect x={0} y={0} width={largeur} height={hauteur} rx={5} fill="url(#fbr)" />
        {portail(138, hauteur, hauteur / 130, true)}
        {portail(112, hauteur, hauteur / 190, false)}
        <Path
          d={`M18 ${hauteur / 2}q6-6 12 0t12 0`}
          fill="none"
          stroke={C.safran}
          strokeWidth={1.2}
          strokeLinecap="round"
        />
        <Circle cx={58} cy={hauteur / 2 - 6} r={2.4} fill={C.safran} />
      </Svg>
    </View>
  );
}

function Logo({ largeur }: { largeur: number }): React.ReactElement {
  const logo = lireLogo("clair");
  if (!logo) {
    return (
      <Text style={{ fontSize: 15, fontWeight: 800, color: C.brique, lineHeight: 1.2 }}>
        Axion-IA.com
      </Text>
    );
  }
  return (
    // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
    <Image src={logo.src} style={{ width: largeur, height: largeur / logo.proportion }} />
  );
}

/** Cachet safran dentelé qui reprend la durée. */
function Cachet({ heures }: { heures: number }): React.ReactElement {
  const points: string[] = [];
  const N = 30;
  for (let i = 0; i <= N * 2; i += 1) {
    const a = (i * Math.PI) / N;
    const r = i % 2 === 0 ? 50 : 45;
    points.push(`${i === 0 ? "M" : "L"}${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`);
  }
  const taille = mm(27);
  return (
    <View
      style={{ position: "absolute", left: mm(119), bottom: -mm(3), width: taille, height: taille }}
    >
      <Svg width={taille} height={taille} viewBox="0 0 100 100">
        <Path d={`${points.join("")}Z`} fill={C.safran} stroke={C.clair} strokeWidth={2} />
        <Circle cx={50} cy={50} r={38} fill="none" stroke={C.briqueProfonde} strokeWidth={1.2} />
      </Svg>
      <View style={{ position: "absolute", left: 0, top: taille * 0.22, width: taille }}>
        <Text
          style={{
            fontSize: 24,
            fontWeight: 800,
            color: C.texte,
            textAlign: "center",
            lineHeight: 1,
          }}
        >
          {String(heures)}
        </Text>
        <Text
          style={{
            fontSize: 9.5,
            fontWeight: 800,
            color: C.texte,
            textAlign: "center",
            lineHeight: 1.2,
          }}
        >
          {heures > 1 ? "heures" : "heure"}
        </Text>
      </View>
    </View>
  );
}

export interface TitreBandeau {
  /** Début du titre, en Manrope. */
  debut: string;
  /** Mot (ou groupe) en Fraunces italique, à la fin. */
  mot: string;
}

/**
 * Bandeau de la première page. Il est dans le flux et grandit avec le titre : `hauteur` est un
 * minimum, le titre et le numéro restent dans le brique quel que soit le nombre de lignes.
 */
function Bandeau({
  titre,
  numero,
  hauteur,
  cachetHeures,
}: {
  titre: TitreBandeau;
  numero: string;
  hauteur: number;
  cachetHeures?: number;
}): React.ReactElement {
  const h = (hauteur * 25.4) / 72;
  const e = Math.min(0.46, (h - 14) / 112);
  return (
    <View
      style={{
        marginTop: -HAUT_SUITE,
        marginHorizontal: -MARGE,
        marginBottom: mm(4),
        minHeight: hauteur,
      }}
      wrap={false}
    >
      {/* Fond : étiré à la hauteur réelle. */}
      <View style={{ position: "absolute", top: 0, bottom: 0, left: 0, width: mm(LARGEUR) }}>
        <Svg width={mm(LARGEUR)} height="100%" viewBox={`0 0 210 ${h}`} preserveAspectRatio="none">
          {defs()}
          <Path d={`M0 0H210V${h}H14A14 14 0 0 1 0 ${h - 14}Z`} fill="url(#fbr)" />
        </Svg>
      </View>
      {/* Décor : jamais déformé, posé sur le bas. */}
      <View style={{ position: "absolute", bottom: 0, left: 0, width: mm(LARGEUR) }}>
        <Svg width={mm(LARGEUR)} height={hauteur} viewBox={`0 0 210 ${h}`}>
          {defs()}
          {portail(180, h, e, true)}
          {portail(153, h, e * 0.66, false)}
          <Path
            d="M139 13q5-5 10 0t10 0"
            fill="none"
            stroke={C.safran}
            strokeWidth={1}
            strokeLinecap="round"
          />
          <Circle cx={131} cy={23} r={2.2} fill={C.safran} />
          <Path d="M199 9l6 2-5 4z" fill={PEP_VERT} stroke={C.clair} strokeWidth={0.6} />
        </Svg>
      </View>
      <View
        style={{
          position: "absolute",
          left: MARGE,
          top: mm(8),
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Logo largeur={mm(33)} />
        <T
          style={{
            width: 230,
            marginLeft: mm(5),
            fontSize: 9.5,
            fontWeight: 800,
            color: C.clair,
            lineHeight: 1.4,
          }}
        >
          {SLOGAN_DEUX_LIGNES}
        </T>
      </View>
      <View
        style={{ marginLeft: MARGE, marginTop: mm(26), width: mm(112) - MARGE, paddingBottom: 8 }}
      >
        <T
          style={{
            fontSize: 25,
            fontWeight: 800,
            letterSpacing: -0.8,
            lineHeight: 1.12,
            color: C.clair,
          }}
        >
          {`${titre.debut} `}
          <Text
            style={{
              fontFamily: SERIF,
              fontStyle: "italic",
              fontWeight: 400,
              letterSpacing: 0,
              color: C.jauneClair,
            }}
          >
            {titre.mot}
          </Text>
        </T>
        <T style={{ fontSize: 10, fontWeight: 800, color: C.clair, lineHeight: 1.4, marginTop: 4 }}>
          {`N° ${numero}`}
        </T>
      </View>
      {cachetHeures !== undefined ? <Cachet heures={cachetHeures} /> : null}
    </View>
  );
}

/** En-tête des pages suivantes. Peint AVANT le bandeau : page 1, il est recouvert et muet. */
function EnTeteReduit({ titre, numero }: { titre: string; numero: string }): React.ReactElement {
  const ligne = (haut: number, style: Style, texte: string) => (
    <Text
      style={[
        { position: "absolute", left: mm(48), width: mm(110), top: haut, lineHeight: 0 },
        style,
      ]}
      render={({ pageNumber }) => (pageNumber > 1 ? texte : "")}
      fixed
    />
  );
  return (
    <View
      style={{ position: "absolute", top: 0, left: 0, width: mm(LARGEUR), height: mm(25) }}
      fixed
    >
      <Svg width={mm(LARGEUR)} height={mm(25)} viewBox="0 0 210 25">
        {defs()}
        {portail(170, 24, 0.11, false)}
        {portail(186, 24, 0.16, true)}
        <Rect x={0} y={24} width={210} height={1} fill={C.brique} />
      </Svg>
      <View style={{ position: "absolute", left: MARGE, top: mm(6.5) }}>
        <Logo largeur={mm(28)} />
      </View>
      {ligne(mm(8), { fontSize: 9.5, fontWeight: 800, color: C.texte }, titre)}
      {ligne(mm(12.5), { fontSize: 9.5, fontWeight: 800, color: C.texte }, `N° ${numero}`)}
      {ligne(mm(17), { fontSize: 8, fontWeight: 700, color: C.brique }, SLOGAN_AXION_COURT)}
    </View>
  );
}

// ============================================================
// Page, avis, filigranes, pied
// ============================================================

function joindre(parts: Array<string | null | undefined>, sep: string): string {
  return parts.filter((p): p is string => Boolean(p && p.trim())).join(sep);
}

function lignesPied(identite: OrganismeIdentite): string[] {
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

export function Pied({
  identite,
  couleur,
}: {
  identite: OrganismeIdentite;
  /** Sur la couverture : texte clair. */
  couleur?: string;
}): React.ReactElement {
  const pied = lignesPied(identite);
  const teinte = couleur !== undefined ? { color: couleur } : {};
  return (
    <View style={[styles.pied, couleur !== undefined ? { borderTopColor: couleur } : {}]} fixed>
      {pied.slice(0, -1).map((l, i) => (
        <T key={i} style={[styles.piedLigne, teinte]}>
          {l}
        </T>
      ))}
      <View style={styles.piedRangee}>
        <View style={{ flex: 1, paddingRight: 10 }}>
          <T style={[styles.piedLigne, teinte]}>{pied.at(-1) ?? ""}</T>
        </View>
        <Text
          style={[styles.piedPage, teinte]}
          render={({ pageNumber, totalPages }) =>
            `Axion-IA.com  ·  ${identite.raisonSociale || "Axion-IA SAS"}  ·  Page ${pageNumber} / ${totalPages}`
          }
          fixed
        />
      </View>
    </View>
  );
}

export interface EtatPiece {
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
}

export function Filigranes({
  numero,
  estCopie = false,
  estSpecimen = false,
}: { numero: string } & EtatPiece): React.ReactElement {
  return (
    <>
      {numero.includes(SEGMENT_ESSAI) ? (
        <Text style={styles.filigrane} fixed>
          ESSAI
        </Text>
      ) : null}
      {estCopie ? (
        <Text style={styles.filigrane} fixed>
          COPIE
        </Text>
      ) : null}
      {estSpecimen ? (
        <Text style={styles.filigrane} fixed>
          SPÉCIMEN
        </Text>
      ) : null}
    </>
  );
}

export function Avis({
  numero,
  estSpecimen = false,
  specimenMotif,
}: { numero: string } & EtatPiece): React.ReactElement {
  return (
    <>
      {estSpecimen ? (
        <View style={styles.avis}>
          <T style={styles.avisTitre}>SPÉCIMEN — sans valeur juridique</T>
          <T style={styles.avisTexte}>
            {specimenMotif ??
              "Identité de l'organisme incomplète : ce document ne peut pas être remis à un client ou un auditeur."}
          </T>
        </View>
      ) : null}
      {numero.includes(SEGMENT_ESSAI) ? (
        <View style={styles.avis}>
          <T style={styles.avisTitre}>ESSAI — pièce sans valeur</T>
          <T style={styles.avisTexte}>
            Pièce d&apos;une session d&apos;essai interne : numéro hors suite légale, jamais remise
            à un client ou un auditeur comme pièce réelle.
          </T>
        </View>
      ) : null}
    </>
  );
}

export interface PageFormationProps extends EtatPiece {
  /** Titre entier, repris en en-tête des pages suivantes. */
  docTitle: string;
  titre: TitreBandeau;
  numero: string;
  identite: OrganismeIdentite;
  /** Hauteur du bandeau, en points. */
  hauteurBandeau?: number;
  cachetHeures?: number;
  children: React.ReactNode;
}

export function PageFormation({
  docTitle,
  titre,
  numero,
  identite,
  hauteurBandeau = 170,
  cachetHeures,
  estCopie,
  estSpecimen,
  specimenMotif,
  children,
}: PageFormationProps): React.ReactElement {
  const etat = {
    numero,
    ...(estCopie !== undefined ? { estCopie } : {}),
    ...(estSpecimen !== undefined ? { estSpecimen } : {}),
    ...(specimenMotif !== undefined ? { specimenMotif } : {}),
  };
  return (
    <Page size="A4" style={styles.page}>
      {EnTeteReduit({ titre: docTitle, numero })}
      {Bandeau({
        titre,
        numero,
        hauteur: hauteurBandeau,
        ...(cachetHeures !== undefined ? { cachetHeures } : {}),
      })}
      {Avis(etat)}
      {children}
      {Pied({ identite })}
      {Filigranes(etat)}
    </Page>
  );
}

/** Pages suivantes sans bandeau (livret, après sa couverture). */
export function PageSuite({
  docTitle,
  numero,
  identite,
  estCopie,
  estSpecimen,
  specimenMotif,
  children,
}: Omit<PageFormationProps, "titre" | "hauteurBandeau" | "cachetHeures">): React.ReactElement {
  const etat = {
    numero,
    ...(estCopie !== undefined ? { estCopie } : {}),
    ...(estSpecimen !== undefined ? { estSpecimen } : {}),
    ...(specimenMotif !== undefined ? { specimenMotif } : {}),
  };
  return (
    <Page size="A4" style={styles.page}>
      {EnTeteReduit({ titre: docTitle, numero })}
      {Avis(etat)}
      {children}
      {Pied({ identite })}
      {Filigranes(etat)}
    </Page>
  );
}

/** Couverture pleine page (livret d'accueil). Le texte et l'encadré sont fournis par le gabarit. */
export function PageCouverture({
  titre,
  sousTitre,
  identite,
  numero,
  estCopie,
  children,
}: {
  titre: TitreBandeau;
  sousTitre: string;
  identite: OrganismeIdentite;
  numero: string;
  estCopie?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Page
      size="A4"
      style={[styles.page, { paddingTop: 0, paddingHorizontal: 0, paddingBottom: 0 }]}
    >
      <View style={{ position: "absolute", top: 0, left: 0, width: mm(LARGEUR), height: mm(297) }}>
        <Svg width={mm(LARGEUR)} height={mm(296.9)} viewBox="0 0 210 297">
          {defs()}
          <Rect x={0} y={0} width={210} height={297} fill="url(#fbr)" />
          {portail(154, 272, 1.2, true)}
          {portail(44, 272, 0.5, false)}
          <Path d="M148 33q5-5 10 0t10 0" fill="none" stroke={C.clair} strokeWidth={1} />
          <Path d="M154 40q5-5 10 0t10 0" fill="none" stroke={C.safran} strokeWidth={1} />
          <Circle cx={188} cy={64} r={3} fill={C.safran} />
          <Path d="M179 116l8 2-2 8-8-2z" fill={C.prune} stroke={C.clair} strokeWidth={0.7} />
          <Path d="M30 196l6 2-5 4z" fill={PEP_VERT} stroke={C.clair} strokeWidth={0.7} />
          <Circle cx={92} cy={232} r={2.4} fill={C.mandarine} />
          <Rect x={0} y={272} width={210} height={25} fill={C.briqueProfonde} />
        </Svg>
      </View>
      <View
        style={{
          position: "absolute",
          left: MARGE,
          top: mm(18),
          flexDirection: "row",
          alignItems: "center",
        }}
      >
        <Logo largeur={mm(42)} />
        <T
          style={{
            width: 240,
            marginLeft: mm(6),
            fontSize: 10,
            fontWeight: 800,
            color: C.clair,
            lineHeight: 1.4,
          }}
        >
          {SLOGAN_DEUX_LIGNES}
        </T>
      </View>
      <View style={{ position: "absolute", left: MARGE, top: mm(46), width: mm(160) }}>
        <T
          style={{
            fontSize: 46,
            fontWeight: 800,
            letterSpacing: -1.5,
            color: C.clair,
            lineHeight: 1.1,
          }}
        >
          {titre.debut}
        </T>
        <T
          style={{
            fontFamily: SERIF,
            fontStyle: "italic",
            fontSize: 52,
            color: C.jauneClair,
            lineHeight: 1.1,
          }}
        >
          {titre.mot}
        </T>
        <TraitFeutre largeur={80} />
        <T style={{ fontSize: 11, fontWeight: 800, color: C.clair, marginTop: 8 }}>{sousTitre}</T>
      </View>
      <View
        style={{
          position: "absolute",
          left: MARGE,
          top: mm(122),
          width: mm(84),
          backgroundColor: C.fond,
          borderRadius: mm(5),
          paddingVertical: mm(5),
          paddingHorizontal: mm(7),
        }}
      >
        {children}
      </View>
      {Pied({ identite, couleur: C.clair })}
      {Filigranes({ numero, ...(estCopie !== undefined ? { estCopie } : {}) })}
    </Page>
  );
}
