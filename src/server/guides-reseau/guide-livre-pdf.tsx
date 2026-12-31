/**
 * Rendu PDF d'un guide « LIVRE » (schéma v2) — @react-pdf/renderer, charte de la marque. INERTE : ce module n'est
 * importé par aucune route (le branchement est le lot L2). Texte seulement venant du corps ; deux « images » : le logo
 * de la marque (PNG du dépôt) et des dessins vectoriels (`<Svg>`). Date de création FIXE (rendu reproductible).
 *
 * Mise en page (dessin 2027) : couverture ivoire et bas « nuit » avec arches et feuille au motif déterministe tiré du
 * code du guide, promesse et résumé, « En chiffres » (absente si vide), sommaire numéroté en DEUX PASSES, un chapitre =
 * une page d'ouverture (numéro 58 pt), étapes en cartes, encadrés teintés, diagnostic, modèles, check-list, plan de
 * trente jours, FAQ, glossaire sur deux colonnes, en-tête et pied paginés, 4e de couverture avec le lien de contact.
 *
 * Coupure des mots : réglée sur CHAQUE texte par le composant local `<T>`, jamais globalement (un réglage global de
 * @react-pdf toucherait aussi les factures et les documents Qualiopi).
 *
 * Chargé À L'APPEL (polices et moteur de rendu ne s'importent jamais au build). NE PAS "use client".
 */
import React from "react";
import { createHash } from "node:crypto";
import {
  Document,
  Page,
  Text,
  View,
  Link,
  Svg,
  Path,
  Rect,
  G,
  StyleSheet,
} from "@react-pdf/renderer";
import { IDENTITE_LEGALE, COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import {
  C,
  Logo,
  SANS,
  SERIF,
  couperAuMot,
  defsDecor,
  enregistrerPolicesDecor,
  mm,
  portail,
  vague,
} from "@/lib/pdf/decor-2027";
// Plomberie PDF (polices Fraunces / Manrope / Inconsolata enregistrées à l'import, nettoyage d'espaces) empruntée à
// `registre-pdf` : AUCUN import direct du domaine Qualiopi ici (garde `qualiopi:isolation-check`).
import { txt as nettoyer, enBuffer } from "@/features/conformite-rgpd/registre-pdf";
import { LIEN_CONTACT } from "./guide-pdf";
import type { LivreAffichable, EncadreLivre, ChapitreLivre } from "./contenu-livre";

const MONO = "Inconsolata";
const MARGE = mm(16);
const LARGEUR_PAGE = 595.28;
const TERRA_CLAIR = "#e9a487";
/** Couleur des cellules claires du motif (valeur d'origine, gardée : le motif reste celui d'avant). */
const CREME = "#faf8f3";
const TERRA = C.brique;

/** Ponctuation double : jamais seule en début de ligne (espace insécable, mêmes mots). */
const txt = (v: string): string =>
  nettoyer(v)
    .replace(/ ([?!:;»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0");

/** Pas de coupure de mot en fin de ligne (« con-tact »). Réglage LOCAL, posé par `<T>`. */
const SANS_COUPURE = (mot: string): string[] => [mot];

/** Texte du livre : enveloppe de `<Text>` qui porte la coupure locale. */
function T(props: React.ComponentProps<typeof Text>) {
  return <Text hyphenationCallback={SANS_COUPURE} {...props} />;
}

const s = StyleSheet.create({
  // Couverture
  pageCouv: { backgroundColor: C.fond, fontFamily: SANS, color: C.texte },
  fondPage: { position: "absolute", top: 0, left: 0 },
  marque: {
    position: "absolute",
    top: mm(16),
    left: mm(18),
    flexDirection: "row",
    alignItems: "center",
  },
  slogan: {
    marginLeft: mm(6),
    width: mm(70),
    fontSize: 11,
    fontWeight: 700,
    lineHeight: 1.35,
    color: C.brique,
  },
  corpsCouv: { position: "absolute", top: mm(43), left: mm(18), width: mm(176) },
  surtitre: { fontSize: 13, fontWeight: 800, color: C.framboise, marginBottom: mm(2) },
  sousTitreCouv: {
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1.4,
    color: C.doux,
    marginTop: mm(1),
    maxWidth: mm(158),
  },
  basCouv: {
    position: "absolute",
    left: mm(18),
    right: mm(18),
    bottom: mm(7),
    borderTopWidth: 0.85,
    borderTopColor: C.clair,
    paddingTop: mm(2),
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    fontSize: 8,
    lineHeight: 1.45,
    color: C.clair,
  },
  // Pages intérieures
  page: {
    backgroundColor: C.fond,
    fontFamily: SANS,
    fontSize: 10.5,
    lineHeight: 1.36,
    color: C.texte,
    paddingTop: mm(30.5),
    paddingBottom: mm(20),
    paddingHorizontal: MARGE,
  },
  enteteTitre: { fontSize: 9.5, fontWeight: 800, lineHeight: 1.35 },
  enteteSlogan: { fontSize: 8.5, fontWeight: 700, lineHeight: 1.35, color: C.brique },
  pied: {
    position: "absolute",
    bottom: mm(7),
    left: MARGE,
    right: MARGE,
    borderTopWidth: 0.85,
    borderTopColor: C.filet,
    paddingTop: mm(2),
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
    fontSize: 8,
    lineHeight: 1.45,
    color: C.doux,
  },
  // ⚠️ `lineHeight: 0` voulu : un `<Text render>` à interligne non nul disparaît (react-pdf 4).
  piedNumero: {
    width: mm(72),
    textAlign: "right",
    fontWeight: 800,
    color: C.texte,
    lineHeight: 0,
    paddingBottom: 3,
  },
  surtitrePage: { fontSize: 10, fontWeight: 800, color: C.framboise, marginBottom: mm(1) },
  titrePage: {
    fontSize: 25,
    fontWeight: 800,
    letterSpacing: -0.8,
    lineHeight: 1.15,
    marginBottom: mm(5),
  },
  accent: {
    fontFamily: SERIF,
    fontStyle: "italic",
    fontWeight: 400,
    letterSpacing: 0,
    color: C.brique,
  },
  promesse: {
    fontSize: 12,
    fontWeight: 700,
    lineHeight: 1.45,
    color: C.briqueProfonde,
    marginBottom: mm(5),
  },
  etiquette: { fontSize: 11, fontWeight: 800, color: C.texte, marginBottom: mm(1.5) },
  corps: { marginBottom: mm(1.8) },
  corpsPetit: { fontSize: 10, lineHeight: 1.34 },
  cartePourQui: {
    backgroundColor: C.pecheClaire,
    borderRadius: mm(4.5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(5),
    marginBottom: mm(5),
  },
  puce: { flexDirection: "row", marginBottom: mm(1.4) },
  pastille: {
    width: mm(2.1),
    height: mm(2.1),
    borderRadius: mm(1.05),
    backgroundColor: C.braise,
    marginTop: mm(1.6),
    marginRight: mm(2.6),
  },
  puceTexte: { flex: 1 },
  // Chiffres
  grilleChiffres: { flexDirection: "row", flexWrap: "wrap", marginHorizontal: -mm(2) },
  carteChiffre: { width: "50%", paddingHorizontal: mm(2), marginBottom: mm(4) },
  carteChiffreFond: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: mm(4.5),
    padding: mm(5),
    minHeight: mm(52),
  },
  chiffreValeur: {
    fontSize: 34,
    fontWeight: 800,
    letterSpacing: -1,
    lineHeight: 1.1,
    color: C.framboise,
  },
  chiffreLibelle: { fontSize: 10.5, lineHeight: 1.42, marginTop: mm(2) },
  chiffreSource: { fontSize: 8, lineHeight: 1.4, color: C.doux, marginTop: mm(2) },
  // Sommaire
  ligneSommaire: { flexDirection: "row", alignItems: "flex-end", paddingVertical: mm(2.4) },
  numSommaire: {
    width: mm(13),
    fontSize: 17,
    fontWeight: 800,
    lineHeight: 1.1,
    color: C.framboise,
  },
  titreSommaireLigne: { flexShrink: 1, fontSize: 12, fontWeight: 700, lineHeight: 1.3 },
  titreSommairePartie: { flexShrink: 1, fontSize: 11, lineHeight: 1.3, color: C.doux },
  conduite: {
    flexGrow: 1,
    height: 9,
    marginHorizontal: 6,
    borderBottomWidth: 1,
    borderBottomColor: C.filet,
    borderBottomStyle: "dotted",
  },
  pageSommaire: { width: 26, textAlign: "right", fontSize: 11, fontWeight: 800 },
  // Chapitres
  ouvertureChapitre: { marginBottom: mm(4) },
  ligneChapitre: { flexDirection: "row", alignItems: "center" },
  grandNum: {
    fontSize: 58,
    fontWeight: 800,
    letterSpacing: -3,
    lineHeight: 1,
    color: C.framboise,
    marginRight: mm(6),
  },
  titreChapitre: {
    flex: 1,
    fontSize: 25,
    fontWeight: 800,
    letterSpacing: -0.8,
    lineHeight: 1.15,
  },
  introChapitre: {
    fontSize: 12,
    fontWeight: 700,
    lineHeight: 1.45,
    color: C.briqueProfonde,
    marginTop: mm(2.4),
  },
  etapes: { marginTop: mm(1.5), marginBottom: mm(2) },
  rangeeEtapes: { flexDirection: "row", columnGap: mm(3), marginBottom: mm(3) },
  etape: {
    flex: 1,
    flexDirection: "row",
    borderRadius: mm(4.5),
    paddingVertical: mm(3),
    paddingHorizontal: mm(4),
  },
  etapeNum: {
    width: mm(8),
    height: mm(8),
    borderRadius: mm(4),
    color: C.papier,
    fontWeight: 800,
    fontSize: 11,
    lineHeight: 1.2,
    textAlign: "center",
    paddingTop: mm(1.6),
    marginRight: mm(3),
  },
  etapeTitre: { fontWeight: 800, lineHeight: 1.3 },
  etapeTexte: { fontSize: 10, lineHeight: 1.32 },
  // Encadrés
  encadre: {
    marginTop: mm(1),
    marginBottom: mm(2.4),
    borderRadius: mm(4.5),
    paddingVertical: mm(2.6),
    paddingHorizontal: mm(5),
  },
  encadreEtiquette: { fontWeight: 800, fontSize: 11, lineHeight: 1.3, marginBottom: mm(1.4) },
  encadreTexte: { fontSize: 10.5, lineHeight: 1.34 },
  encadreModeleTexte: { fontFamily: MONO, fontSize: 10, lineHeight: 1.3 },
  ligneAttention: { flexDirection: "row", alignItems: "center", marginBottom: mm(1.4) },
  aRetenir: {
    backgroundColor: C.pecheClaire,
    borderRadius: mm(4.5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(5),
    marginTop: mm(1),
  },
  // Pages pratiques
  titreSection: {
    fontSize: 20,
    fontWeight: 800,
    letterSpacing: -0.6,
    lineHeight: 1.2,
    marginBottom: mm(2),
  },
  introSection: { color: C.doux, marginBottom: mm(3) },
  carte: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: mm(4.5),
    paddingVertical: mm(2.4),
    paddingHorizontal: mm(5),
    marginBottom: mm(2.2),
  },
  carteTitre: { fontSize: 13, fontWeight: 800, lineHeight: 1.25, marginBottom: mm(1) },
  sousEtiquette: {
    fontWeight: 800,
    fontSize: 9,
    color: C.brique,
    marginTop: mm(1.1),
    marginBottom: mm(0.4),
  },
  boiteModele: {
    backgroundColor: C.fond,
    borderRadius: mm(3),
    paddingVertical: mm(2),
    paddingHorizontal: mm(3.5),
    marginTop: mm(1.6),
  },
  // Diagnostic
  lignesDiag: { borderTopWidth: 1, borderTopColor: C.filet, marginTop: mm(1) },
  ligneDiag: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: mm(2),
    borderBottomWidth: 1,
    borderBottomColor: C.filet,
  },
  numDiag: { width: mm(9), fontSize: 12, fontWeight: 800, color: C.framboise },
  questionDiag: { flex: 1, fontSize: 10.5, lineHeight: 1.4, paddingRight: 10 },
  colDiag: { width: 40, alignItems: "center" },
  enteteColDiag: { fontWeight: 800, fontSize: 9, color: C.doux },
  palier: { flexDirection: "row", marginBottom: mm(2) },
  palierSeuil: { width: mm(42), fontWeight: 800, color: C.briqueProfonde, paddingRight: 10 },
  palierTexte: { flex: 1 },
  // Check-list, erreurs, plan
  ligneCase: { flexDirection: "row", marginBottom: mm(2) },
  caseSvg: { marginRight: 10, marginTop: 2.5 },
  semaine: {
    backgroundColor: C.papier,
    borderWidth: 0.85,
    borderColor: C.filet,
    borderRadius: mm(4.5),
    paddingVertical: mm(3),
    paddingHorizontal: mm(5),
    marginBottom: mm(3),
  },
  semaineTitre: { fontWeight: 800, fontSize: 13, color: C.framboise, marginBottom: 2 },
  semaineObjectif: { fontWeight: 700, lineHeight: 1.4, marginBottom: mm(1.6) },
  erreur: { flexDirection: "row", marginBottom: mm(3) },
  // FAQ, glossaire
  question: { fontWeight: 800, fontSize: 11.5, lineHeight: 1.3, marginBottom: 3 },
  deuxColonnes: { flexDirection: "row", marginHorizontal: -mm(3) },
  colonne: { width: "50%", paddingHorizontal: mm(3) },
  terme: { fontWeight: 800, color: C.brique, marginBottom: 1 },
  definition: { fontSize: 10, lineHeight: 1.34, marginBottom: mm(3) },
  conclusion: {
    fontSize: 12,
    lineHeight: 1.5,
    backgroundColor: C.pecheClaire,
    borderRadius: mm(4.5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(5),
  },
  // 4e de couverture
  pageDos: { backgroundColor: C.prune, fontFamily: SANS, color: C.clair, fontSize: 10.5 },
  contenuDos: { position: "absolute", top: mm(26), left: mm(18), width: mm(150) },
  titreDos: {
    fontSize: 26,
    fontWeight: 800,
    letterSpacing: -0.8,
    lineHeight: 1.2,
    color: C.clair,
    marginBottom: mm(3),
  },
  texteDos: {
    fontSize: 12,
    lineHeight: 1.55,
    color: C.clair,
    marginBottom: mm(6),
    maxWidth: mm(140),
  },
  boutonLien: {
    alignSelf: "flex-start",
    backgroundColor: C.safran,
    color: C.texte,
    borderRadius: mm(3.5),
    fontWeight: 800,
    fontSize: 12,
    paddingVertical: mm(3.5),
    paddingHorizontal: mm(7),
    textDecoration: "none",
    marginBottom: mm(3),
  },
  urlDos: { fontSize: 10, color: C.clair, marginBottom: 6 },
});

const DATE_FIXE = new Date("2026-01-01T00:00:00Z");
const num = (i: number) => String(i + 1).padStart(2, "0");

/* ------------------------------------------------------------------------------------------------------------ */
/* Motif de couverture — déterministe : tiré de l'empreinte du CODE du guide, rien d'aléatoire.                    */
/* ------------------------------------------------------------------------------------------------------------ */

export const MOTIF = { colonnes: 6, lignes: 4, hauteur: 400 } as const;

/** `n` octets pseudo-aléatoires mais STABLES pour un code donné (SHA-256 enchaînés). */
export function octetsDuMotif(code: string, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; out.length < n; i++) {
    out.push(...createHash("sha256").update(`${code}:${i}`, "utf8").digest());
  }
  return out.slice(0, n);
}

interface CelluleMotif {
  d: string;
  rempli: boolean;
  couleur: string;
  opacite: number;
}

/** Quart d'ellipse rempli (sommet au coin `k`) ou arc seul, dans la cellule (x, y, w, h), à l'échelle `f`. */
function trace(
  k: number,
  x: number,
  y: number,
  w: number,
  h: number,
  f: number,
  rempli: boolean,
): string {
  const rx = w * f;
  const ry = h * f;
  const [cx, cy, sx, sy, ex, ey] = [
    [x, y, x + rx, y, x, y + ry],
    [x + w, y, x + w, y + ry, x + w - rx, y],
    [x + w, y + h, x + w - rx, y + h, x + w, y + h - ry],
    [x, y + h, x, y + h - ry, x + rx, y + h],
  ][k]!;
  const arc = `A ${rx} ${ry} 0 0 1 ${ex} ${ey}`;
  return rempli ? `M ${cx} ${cy} L ${sx} ${sy} ${arc} Z` : `M ${sx} ${sy} ${arc}`;
}

/** Les 24 cellules du motif (grille 6 colonnes × 4 lignes, cellules presque carrées). Pur et testable. */
export function cellulesMotif(code: string): CelluleMotif[] {
  const { colonnes, lignes, hauteur } = MOTIF;
  const w = LARGEUR_PAGE / colonnes;
  const h = hauteur / lignes;
  const o = octetsDuMotif(code, colonnes * lignes * 4);
  const cellules: CelluleMotif[] = [];
  for (let r = 0; r < lignes; r++) {
    for (let c = 0; c < colonnes; c++) {
      const i = (r * colonnes + c) * 4;
      const x = c * w;
      const y = r * h;
      const forme = o[i]! % 6;
      const coin = o[i + 1]! % 4;
      const couleur = o[i + 2]! % 3 === 0 ? TERRA_CLAIR : CREME;
      const opacite = Math.round((0.15 + (o[i + 3]! / 255) * 0.45) * 100) / 100;
      if (forme === 3 || forme === 4) {
        const d = [1, 0.66, 0.33].map((f) => trace(coin, x, y, w, h, f, false)).join(" ");
        cellules.push({ d, rempli: false, couleur, opacite });
      } else {
        cellules.push({ d: trace(coin, x, y, w, h, 1, true), rempli: true, couleur, opacite });
      }
    }
  }
  return cellules;
}

/** Bas « nuit », arches et feuille : le motif propre au guide est dessiné DANS la feuille. */
function FondCouverture({ code }: { code: string }) {
  const cellules = cellulesMotif(code);
  const echelle = 52 / LARGEUR_PAGE;
  return (
    <Svg width={mm(210)} height={mm(297)} viewBox="0 0 210 297" style={s.fondPage}>
      {defsDecor()}
      <Path d="M0 158A24 24 0 0 1 24 134H210V297H0Z" fill="url(#d7nuit)" />
      {portail(158, 275, 1.04, true)}
      <G transform="rotate(-5 72 214)">
        <Rect x={38} y={164} width={66} height={88} rx={4} fill={C.fond} />
        <Rect x={45} y={172} width={30} height={5} rx={2.5} fill={C.brique} />
        <Rect x={45} y={181} width={19} height={2.6} rx={1.3} fill={C.filet} />
        <G transform={`translate(45 190) scale(${echelle})`}>
          {cellules.map((c, i) => {
            const couleur = c.couleur === TERRA_CLAIR ? C.mandarine : C.framboise;
            return c.rempli ? (
              <Path key={i} d={c.d} fill={couleur} opacity={c.opacite + 0.3} />
            ) : (
              <Path
                key={i}
                d={c.d}
                fill="none"
                stroke={couleur}
                strokeWidth={3.5}
                opacity={c.opacite + 0.3}
              />
            );
          })}
        </G>
        <Rect x={66} y={232} width={31} height={13} rx={4} fill={C.safran} />
        <Rect x={71} y={237.2} width={21} height={2.8} rx={1.4} fill={C.texte} />
        <Path d="M50 232.6a6.4 6.4 0 1 0 0.01 0Z" fill={C.vert} />
        <Path
          d="M47 239.2l2.2 2.2 4.2-4.6"
          fill="none"
          stroke={C.papier}
          strokeWidth={1.5}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </G>
      {vague(118, 150, C.clair, 1.2)}
      {vague(124, 157, C.safran, 1.2)}
      <Path d="M24 259a3 3 0 1 0 0.01 0Z" fill={C.safran} />
      <Rect
        x={108.5}
        y={250.5}
        width={7}
        height={7}
        rx={1}
        fill={C.brique}
        stroke={C.clair}
        strokeWidth={0.7}
      />
      <Path d="M24 152l6 2-5 4z" fill={C.anis} stroke={C.clair} strokeWidth={0.7} />
      <Rect x={0} y={273} width={210} height={24} fill={C.nuit} />
    </Svg>
  );
}

/** Taille du titre de couverture : 54 pt jusqu'à 30 caractères, 44 pt jusqu'à 60, 36 pt au-delà. */
export function taillePoliceTitre(titre: string): number {
  return titre.length <= 30 ? 54 : titre.length <= 60 ? 44 : 36;
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Petits composants                                                                                              */
/* ------------------------------------------------------------------------------------------------------------ */

/** Collecte des numéros de page par repère (passe 1 du sommaire). */
export type Collecte = Record<string, number>;

/**
 * Repère invisible : à la mise en page, note le `pageNumber` de l'endroit où il tombe. Hauteur nulle : il ne change
 * RIEN à la pagination (c'est ce que prouve le test des deux passes).
 */
function noter(collecte: Collecte, id: string, page: number): string {
  collecte[id] = page;
  return "";
}

function Repere({ id, collecte }: { id: string; collecte: Collecte }) {
  return (
    <T
      style={{ height: 0, fontSize: 1, lineHeight: 0 }}
      render={({ pageNumber }) => noter(collecte, id, pageNumber)}
    />
  );
}

/** En-tête (logo, partie, titre, slogan, arches sur un filet brique) et pied paginé des pages intérieures. */
function Cadre({ titre, partie }: { titre: string; partie: string }) {
  const coupe = (t: string) => (t.length > 58 ? `${t.slice(0, 57).trimEnd()}…` : t);
  return (
    <>
      <View style={{ position: "absolute", top: 0, left: 0, width: mm(210), height: mm(27) }} fixed>
        <Svg width={mm(210)} height={mm(27)} viewBox="0 0 210 27">
          {defsDecor()}
          <Rect x={0} y={25} width={210} height={1.3} fill="url(#d7br)" />
          {portail(186, 25, 0.17, true)}
          {portail(171.5, 25, 0.12, false)}
        </Svg>
        <View style={{ position: "absolute", left: MARGE, top: mm(7) }}>
          <Logo largeur={mm(28)} />
        </View>
        <View style={{ position: "absolute", left: mm(49), top: mm(6), width: mm(112) }}>
          <T style={s.enteteTitre}>{`Guide pratique · ${coupe(txt(partie))}`}</T>
          <T style={s.enteteTitre}>{coupe(txt(titre))}</T>
          <T style={s.enteteSlogan}>{SLOGAN_AXION_COURT}</T>
        </View>
      </View>
      <View style={s.pied} fixed>
        <View>
          <T>{`${IDENTITE_LEGALE.legalName} · Partout en France`}</T>
          <T>{`${COORDONNEES_PUBLIQUES.contactEmail} · axion-ia.com`}</T>
        </View>
        <Text
          style={s.piedNumero}
          render={({ pageNumber, totalPages }) =>
            `Axion-IA.com · ${IDENTITE_LEGALE.legalName} · Page ${pageNumber} / ${totalPages}`
          }
          fixed
        />
      </View>
    </>
  );
}

/** Titre avec un mot en Fraunces italique (mêmes mots, même ordre). */
function TitreAccent({
  style,
  texte,
}: {
  style: ReturnType<typeof StyleSheet.create>[string];
  texte: string;
}) {
  const [avant, mot, apres] = couperAuMot(texte);
  return (
    <T style={style}>
      {avant}
      {mot === "" ? null : <Text style={s.accent}>{mot}</Text>}
      {apres}
    </T>
  );
}

function Case() {
  return (
    <Svg width={9} height={9} style={s.caseSvg}>
      <Rect x={0.5} y={0.5} width={8} height={8} stroke={TERRA} strokeWidth={1} fill="none" />
    </Svg>
  );
}

function Croix() {
  return (
    <Svg width={12} height={12} style={{ marginRight: 8, marginTop: 1 }}>
      <Path d="M1 1 L11 11 M11 1 L1 11" stroke={TERRA} strokeWidth={1.6} fill="none" />
    </Svg>
  );
}

function Pastilles({ lignes }: { lignes: string[] }) {
  return (
    <>
      {lignes.map((p, i) => (
        <View key={i} style={s.puce} wrap={false}>
          <View style={s.pastille} />
          <T style={s.puceTexte}>{txt(p)}</T>
        </View>
      ))}
    </>
  );
}

function TitrePartie({
  id,
  collecte,
  etiquette,
  titre,
  intro,
  children,
}: {
  id: string;
  collecte: Collecte;
  etiquette: string;
  titre: string;
  intro?: string;
  /** Premier élément qui suit : posé AVEC le titre, jamais de titre orphelin en bas de page. */
  children?: React.ReactNode;
}) {
  return (
    <View wrap={false}>
      <Repere id={id} collecte={collecte} />
      <T style={s.surtitrePage}>{etiquette}</T>
      <TitreAccent style={s.titreSection} texte={titre} />
      {intro ? <T style={s.introSection}>{txt(intro)}</T> : <View style={{ height: 8 }} />}
      {children}
    </View>
  );
}

/** Une partie du flux final : titre + premier élément indissociables, le reste suit. Rien si la liste est vide. */
function Partie(props: {
  id: string;
  collecte: Collecte;
  etiquette: string;
  titre: string;
  intro?: string;
  elements: React.ReactNode[];
}) {
  const { elements, ...tete } = props;
  if (elements.length === 0) return null;
  return (
    <>
      <TitrePartie {...tete}>{elements[0]}</TitrePartie>
      {elements.slice(1)}
      <View style={{ height: 12 }} />
    </>
  );
}

/**
 * Glossaire sur deux colonnes, sécable ENTRE deux définitions, jamais au milieu d'une. Le premier
 * bloc (la tête de chaque colonne) part avec le titre ; le reste passe à la page suivante au besoin.
 */
function blocsGlossaire(glossaire: LivreAffichable["glossaire"]): React.ReactNode[] {
  if (glossaire.length === 0) return [];
  const moitie = Math.ceil(glossaire.length / 2);
  const colonnes = [glossaire.slice(0, moitie), glossaire.slice(moitie)];
  const rangee = (cle: string, debut: number, fin: number | undefined, insecable: boolean) => (
    <View key={cle} style={s.deuxColonnes} wrap={!insecable}>
      {colonnes.map((colonne, col) => (
        <View key={col} style={s.colonne}>
          {colonne.slice(debut, fin).map((g, i) => (
            <View key={i} wrap={false}>
              <T style={s.terme}>{txt(g.terme)}</T>
              <T style={s.definition}>{txt(g.definition)}</T>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
  return [rangee("tete", 0, 1, true), rangee("suite", 1, undefined, false)];
}

const SORTES_ENCADRE: Record<
  EncadreLivre["type"],
  { libelle: string; fond: string; texte: string }
> = {
  exemple: { libelle: "Exemple", fond: C.safran, texte: C.texte },
  attention: { libelle: "Attention", fond: C.rose, texte: C.framboise },
  astuce: { libelle: "Astuce", fond: C.anis, texte: C.texte },
  modele: { libelle: "Modèle à copier", fond: C.papier, texte: C.brique },
};

function Triangle() {
  return (
    <Svg width={15} height={13} style={{ marginRight: 7 }}>
      <Path d="M7.5 0.5 L14.5 12.5 L0.5 12.5 Z" fill={C.framboise} />
      <Rect x={6.8} y={4.4} width={1.4} height={4.4} fill={CREME} />
      <Rect x={6.8} y={9.6} width={1.4} height={1.4} fill={CREME} />
    </Svg>
  );
}

function Encadre({ e }: { e: EncadreLivre }) {
  const k = SORTES_ENCADRE[e.type];
  const etiquette = `${k.libelle} · ${txt(e.titre)}`;
  const modele = e.type === "modele";
  const attention = e.type === "attention";
  return (
    <View
      style={{
        ...s.encadre,
        backgroundColor: k.fond,
        ...(modele ? { borderWidth: 0.85, borderColor: C.filet } : {}),
      }}
      wrap={modele}
      minPresenceAhead={modele ? 120 : 0}
    >
      {attention ? (
        <View style={s.ligneAttention}>
          <Triangle />
          <T style={[s.encadreEtiquette, { color: k.texte, marginBottom: 0 }]}>{etiquette}</T>
        </View>
      ) : (
        <T style={[s.encadreEtiquette, { color: k.texte }]}>{etiquette}</T>
      )}
      <T style={modele ? s.encadreModeleTexte : s.encadreTexte}>{txt(e.texte)}</T>
    </View>
  );
}

const TEINTES_ETAPES: ReadonlyArray<readonly [string, string]> = [
  [C.pecheClaire, C.brique],
  [C.rose, C.framboise],
  [C.anis, C.vert],
  [C.pecheClaire, C.prune],
];

/** « Pas à pas » : cartes teintées, deux par rangée ; une rangée ne se coupe pas. */
function Etapes({ etapes }: { etapes: ChapitreLivre["etapes"] }) {
  const rangees: number[][] = [];
  etapes.forEach((_, i) => (i % 2 === 0 ? rangees.push([i]) : rangees.at(-1)!.push(i)));
  const carte = (i: number) => {
    const [fond, plein] = TEINTES_ETAPES[i % TEINTES_ETAPES.length]!;
    return (
      <View key={i} style={[s.etape, { backgroundColor: fond }]}>
        <T style={[s.etapeNum, { backgroundColor: plein }]}>{String(i + 1)}</T>
        <View style={{ flex: 1 }}>
          <T style={s.etapeTitre}>{txt(etapes[i]!.titre)}</T>
          <T style={s.etapeTexte}>{txt(etapes[i]!.texte)}</T>
        </View>
      </View>
    );
  };
  return (
    <View style={s.etapes}>
      {rangees.map((r, n) => (
        <View key={n} wrap={false}>
          {n === 0 ? <T style={s.etiquette}>Pas à pas</T> : null}
          <View style={s.rangeeEtapes}>
            {r.map(carte)}
            {r.length === 1 ? <View style={{ flex: 1 }} /> : null}
          </View>
        </View>
      ))}
    </View>
  );
}

/** Répartit les encadrés entre les paragraphes (après le 1er, puis à intervalles réguliers) et place les étapes. */
function CorpsChapitre({ ch }: { ch: ChapitreLivre }) {
  const np = ch.paragraphes.length;
  const ne = ch.encadres.length;
  const apres = new Map<number, EncadreLivre[]>();
  ch.encadres.forEach((e, k) => {
    const pos = Math.min(np - 1, Math.max(0, Math.round(((k + 1) * np) / (ne + 1)) - 1));
    apres.set(pos, [...(apres.get(pos) ?? []), e]);
  });
  const posEtapes = Math.min(np - 1, 1);
  return (
    <>
      {ch.paragraphes.map((p, j) => (
        <React.Fragment key={j}>
          <T style={s.corps} orphans={3} widows={3}>
            {txt(p)}
          </T>
          {j === posEtapes && ch.etapes.length > 0 && <Etapes etapes={ch.etapes} />}
          {(apres.get(j) ?? []).map((e, i) => (
            <Encadre key={i} e={e} />
          ))}
        </React.Fragment>
      ))}
      {ch.aRetenir.length > 0 && (
        <View style={s.aRetenir} wrap={false}>
          <T style={s.etiquette}>À retenir</T>
          <Pastilles lignes={ch.aRetenir} />
        </View>
      )}
    </>
  );
}

/* ------------------------------------------------------------------------------------------------------------ */
/* Le livre                                                                                                       */
/* ------------------------------------------------------------------------------------------------------------ */

interface EntreeSommaire {
  id: string;
  numero: string | null;
  titre: string;
}

function entreesSommaire(l: LivreAffichable): EntreeSommaire[] {
  const e: EntreeSommaire[] = [];
  if (l.diagnostic.questions.length > 0)
    e.push({ id: "diagnostic", numero: null, titre: "Faites le point" });
  l.chapitres.forEach((c, i) => e.push({ id: `ch${i}`, numero: num(i), titre: txt(c.titre) }));
  if (l.exemplesMetiers.length > 0)
    e.push({ id: "exemples", numero: null, titre: "Des exemples dans votre métier" });
  if (l.modeles.length > 0) e.push({ id: "modeles", numero: null, titre: "Modèles à copier" });
  if (l.erreurs.length > 0) e.push({ id: "erreurs", numero: null, titre: "Les erreurs à éviter" });
  if (l.checklist.length > 0) e.push({ id: "checklist", numero: null, titre: "Votre check-list" });
  if (l.plan30.length > 0)
    e.push({ id: "plan", numero: null, titre: "Votre plan de trente jours" });
  if (l.faq.length > 0) e.push({ id: "faq", numero: null, titre: "Questions fréquentes" });
  if (l.glossaire.length > 0) e.push({ id: "glossaire", numero: null, titre: "Glossaire" });
  if (l.conclusion !== "") e.push({ id: "conclusion", numero: null, titre: "Pour conclure" });
  return e;
}

export interface PropsLivrePdf {
  livre: LivreAffichable;
  /** Code du guide : graine du motif de couverture. */
  code: string;
  /** Numéros de page par repère (passe 2). `null` en passe 1 : le sommaire garde la même largeur de colonne. */
  numeros: Collecte | null;
  /** Reçoit les numéros de page notés pendant la mise en page (passe 1). */
  collecte: Collecte;
}

export function LivrePdf({ livre, code, numeros, collecte }: PropsLivrePdf) {
  const entite = txt(IDENTITE_LEGALE.legalName);
  const titre = txt(livre.titre);
  const sommaire = entreesSommaire(livre);
  const partieDe = (p: string) => p;
  return (
    <Document
      title={titre}
      author={IDENTITE_LEGALE.legalName}
      creator={IDENTITE_LEGALE.legalName}
      producer={IDENTITE_LEGALE.legalName}
      creationDate={DATE_FIXE}
      modificationDate={DATE_FIXE}
    >
      {/* Couverture : ni en-tête ni pied paginé */}
      <Page size="A4" style={s.pageCouv}>
        <FondCouverture code={code} />
        <View style={s.marque}>
          <Logo largeur={mm(45)} />
          <T style={s.slogan}>{SLOGAN_AXION_COURT}</T>
        </View>
        <View style={s.corpsCouv}>
          <T style={s.surtitre}>Guide pratique · Collection Axion-IA.com</T>
          <TitreAccent
            style={{
              fontWeight: 800,
              letterSpacing: -1.5,
              fontSize: taillePoliceTitre(titre),
              maxLines: 4,
              lineHeight: 1.05,
              marginBottom: mm(1.5),
            }}
            texte={titre}
          />
          <Svg width={mm(80)} height={mm(4)} viewBox="0 0 80 4">
            <Path
              d="M1 2.6Q20 0.4 40 2.2T79 2"
              fill="none"
              stroke={C.braise}
              strokeWidth={1}
              strokeLinecap="round"
            />
          </Svg>
          {livre.sousTitre !== "" && <T style={s.sousTitreCouv}>{txt(livre.sousTitre)}</T>}
        </View>
        <View style={s.basCouv}>
          <View>
            <T>{`${IDENTITE_LEGALE.legalName} · Partout en France`}</T>
            <T>{`${COORDONNEES_PUBLIQUES.contactEmail} · axion-ia.com`}</T>
          </View>
          <T style={{ fontWeight: 800 }}>Axion-IA.com · Édition {txt(livre.edition)}</T>
        </View>
      </Page>

      {/* Promesse et résumé */}
      {(livre.promesse !== "" || livre.resume.length > 0) && (
        <Page size="A4" style={s.page}>
          <Cadre titre={titre} partie={partieDe("Promesse et résumé")} />
          <T style={s.surtitrePage}>Avant de commencer</T>
          <TitreAccent style={s.titrePage} texte="Ce que ce guide vous apporte" />
          {livre.promesse !== "" && <T style={s.promesse}>{txt(livre.promesse)}</T>}
          {livre.pourQui !== "" && (
            <View style={s.cartePourQui} wrap={false}>
              <T style={s.etiquette}>Pour qui ?</T>
              <T style={s.corpsPetit}>{txt(livre.pourQui)}</T>
            </View>
          )}
          {livre.resume.length > 0 && (
            <View>
              <T style={s.etiquette}>En résumé</T>
              <Pastilles lignes={livre.resume} />
            </View>
          )}
        </Page>
      )}

      {/* En chiffres : absente si vide */}
      {livre.chiffres.length > 0 && (
        <Page size="A4" style={s.page}>
          <Cadre titre={titre} partie="En chiffres" />
          <T style={s.surtitrePage}>Repères vérifiés</T>
          <T style={s.titrePage}>En chiffres</T>
          <View style={s.grilleChiffres}>
            {livre.chiffres.map((c, i) => (
              <View key={i} style={s.carteChiffre} wrap={false}>
                <View style={s.carteChiffreFond}>
                  <T style={s.chiffreValeur}>{txt(c.valeur)}</T>
                  <T style={s.chiffreLibelle}>{txt(c.libelle)}</T>
                  <T style={s.chiffreSource}>
                    {txt(c.source)} · {txt(c.datePublication.slice(0, 4))}
                  </T>
                  <T style={s.chiffreSource}>{txt(c.url)}</T>
                </View>
              </View>
            ))}
          </View>
        </Page>
      )}

      {/* Sommaire (2 passes) */}
      <Page size="A4" style={s.page}>
        <Cadre titre={titre} partie="Sommaire" />
        <T style={s.surtitrePage}>Dans ce guide</T>
        <T style={s.titrePage}>Sommaire</T>
        {sommaire.map((e) => (
          <View key={e.id} style={s.ligneSommaire} wrap={false}>
            <T style={s.numSommaire}>{e.numero ?? ""}</T>
            <T style={e.numero ? s.titreSommaireLigne : s.titreSommairePartie}>{e.titre}</T>
            <View style={s.conduite} />
            <T style={s.pageSommaire}>
              {numeros?.[e.id] !== undefined ? String(numeros[e.id]) : "–"}
            </T>
          </View>
        ))}
      </Page>

      {/* Diagnostic */}
      {livre.diagnostic.questions.length > 0 && (
        <Page size="A4" style={s.page}>
          <Cadre titre={titre} partie="Faites le point" />
          <Repere id="diagnostic" collecte={collecte} />
          <T style={s.surtitrePage}>Diagnostic</T>
          <TitreAccent style={s.titrePage} texte="Faites le point" />
          {livre.diagnostic.consigne !== "" && (
            <T style={s.introSection}>{txt(livre.diagnostic.consigne)}</T>
          )}
          <View style={s.lignesDiag}>
            <View style={[s.ligneDiag, { paddingVertical: 4 }]} wrap={false}>
              <View style={{ width: 24 }} />
              <View style={{ flex: 1 }} />
              <View style={s.colDiag}>
                <T style={s.enteteColDiag}>Oui</T>
              </View>
              <View style={s.colDiag}>
                <T style={s.enteteColDiag}>Non</T>
              </View>
            </View>
            {livre.diagnostic.questions.map((q, i) => (
              <View key={i} style={s.ligneDiag} wrap={false}>
                <T style={s.numDiag}>{num(i)}</T>
                <T style={s.questionDiag}>{txt(q)}</T>
                <View style={s.colDiag}>
                  <Svg width={9} height={9}>
                    <Rect
                      x={0.5}
                      y={0.5}
                      width={8}
                      height={8}
                      stroke={TERRA}
                      strokeWidth={1}
                      fill="none"
                    />
                  </Svg>
                </View>
                <View style={s.colDiag}>
                  <Svg width={9} height={9}>
                    <Rect
                      x={0.5}
                      y={0.5}
                      width={8}
                      height={8}
                      stroke={TERRA}
                      strokeWidth={1}
                      fill="none"
                    />
                  </Svg>
                </View>
              </View>
            ))}
          </View>
          {livre.diagnostic.lecture.length > 0 && (
            <View style={{ marginTop: 18 }} wrap={false}>
              <T style={s.etiquette}>Comment lire votre résultat</T>
              {livre.diagnostic.lecture.map((p, i, tous) => {
                const suivant = tous[i + 1];
                const seuil =
                  p.seuil === 0 && suivant
                    ? `Moins de ${suivant.seuil} « oui »`
                    : suivant
                      ? suivant.seuil - 1 > p.seuil
                        ? `${p.seuil} à ${suivant.seuil - 1} « oui »`
                        : `${p.seuil} « oui »`
                      : `${p.seuil} « oui » ou plus`;
                return (
                  <View key={i} style={s.palier}>
                    <T style={s.palierSeuil}>{seuil}</T>
                    <T style={s.palierTexte}>{txt(p.texte)}</T>
                  </View>
                );
              })}
            </View>
          )}
        </Page>
      )}

      {/* Chapitres : chacun ouvre une nouvelle page */}
      {livre.chapitres.map((ch, i) => (
        <Page key={i} size="A4" style={s.page}>
          <Cadre titre={titre} partie={`${num(i)} · ${txt(ch.titre)}`} />
          <View style={s.ouvertureChapitre}>
            <Repere id={`ch${i}`} collecte={collecte} />
            <View style={s.ligneChapitre} wrap={false}>
              <T style={s.grandNum}>{num(i)}</T>
              <TitreAccent style={s.titreChapitre} texte={txt(ch.titre)} />
            </View>
            {ch.intro !== "" && <T style={s.introChapitre}>{txt(ch.intro)}</T>}
          </View>
          <CorpsChapitre ch={ch} />
        </Page>
      ))}

      {/* Exemples, modèles, erreurs, check-list, plan, FAQ, glossaire, conclusion : un seul flux */}
      {(livre.exemplesMetiers.length > 0 ||
        livre.modeles.length > 0 ||
        livre.erreurs.length > 0 ||
        livre.checklist.length > 0 ||
        livre.plan30.length > 0 ||
        livre.faq.length > 0 ||
        livre.glossaire.length > 0 ||
        livre.conclusion !== "") && (
        <Page size="A4" style={s.page}>
          <Cadre titre={titre} partie="Passer à l'action" />
          <Partie
            id="exemples"
            collecte={collecte}
            etiquette="Cas concrets"
            titre="Des exemples dans votre métier"
            intro="Des situations fictives et anonymes, pour vous reconnaître et vous inspirer."
            elements={livre.exemplesMetiers.map((m, i) => (
              <View key={i} style={s.carte} wrap={false}>
                <T style={s.carteTitre}>{txt(m.metier)}</T>
                <T style={s.sousEtiquette}>La situation</T>
                <T style={s.corpsPetit}>{txt(m.situation)}</T>
                <T style={s.sousEtiquette}>La démarche</T>
                <T style={s.corpsPetit}>{txt(m.demarche)}</T>
                <T style={s.sousEtiquette}>Ce qui a été observé</T>
                <T style={s.corpsPetit}>{txt(m.effetObserve)}</T>
              </View>
            ))}
          />
          <Partie
            id="modeles"
            collecte={collecte}
            etiquette="Prêts à l'emploi"
            titre="Modèles à copier"
            intro="Copiez, remplacez ce qui est entre crochets, puis relisez toujours le résultat."
            elements={livre.modeles.map((m, i) => (
              <View key={i} style={s.carte} wrap={false}>
                <T style={s.carteTitre}>{txt(m.titre)}</T>
                <T style={s.sousEtiquette}>
                  {m.type === "prompt"
                    ? "Consigne à copier"
                    : m.type === "courriel"
                      ? "Courriel à copier"
                      : "Trame à copier"}
                </T>
                <T style={[s.corpsPetit, { fontFamily: SERIF, fontStyle: "italic" }]}>
                  {txt(m.usage)}
                </T>
                <View style={s.boiteModele}>
                  <T style={s.encadreModeleTexte}>{txt(m.texte)}</T>
                </View>
              </View>
            ))}
          />
          <Partie
            id="erreurs"
            collecte={collecte}
            etiquette="À savoir"
            titre="Les erreurs à éviter"
            elements={livre.erreurs.map((e, i) => (
              <View key={i} style={s.erreur} wrap={false}>
                <Croix />
                <View style={{ flex: 1 }}>
                  <T style={[s.corpsPetit, { fontWeight: "bold" }]}>{txt(e.erreur)}</T>
                  <T style={s.corpsPetit}>{txt(e.correction)}</T>
                </View>
              </View>
            ))}
          />
          <Partie
            id="checklist"
            collecte={collecte}
            etiquette="À cocher"
            titre="Votre check-list"
            elements={livre.checklist.map((c, i) => (
              <View key={i} style={s.ligneCase} wrap={false}>
                <Case />
                <T style={[s.puceTexte, { fontSize: 10 }]}>{txt(c)}</T>
              </View>
            ))}
          />
          <Partie
            id="plan"
            collecte={collecte}
            etiquette="Semaine après semaine"
            titre="Votre plan de trente jours"
            elements={livre.plan30.map((w, i) => (
              <View key={i} style={s.semaine} wrap={false}>
                <T style={s.semaineTitre}>Semaine {i + 1}</T>
                <T style={s.semaineObjectif}>{txt(w.objectif)}</T>
                {w.actions.map((a, j) => (
                  <View key={j} style={s.ligneCase}>
                    <Case />
                    <T style={[s.puceTexte, { fontSize: 9.5 }]}>{txt(a)}</T>
                  </View>
                ))}
              </View>
            ))}
          />
          <Partie
            id="faq"
            collecte={collecte}
            etiquette="Vos questions"
            titre="Questions fréquentes"
            elements={livre.faq.map((f, i) => (
              <View key={i} style={{ marginBottom: 10 }} wrap={false}>
                <T style={s.question}>{txt(f.question)}</T>
                <T style={s.corpsPetit}>{txt(f.reponse)}</T>
              </View>
            ))}
          />
          <Partie
            id="glossaire"
            collecte={collecte}
            etiquette="Les mots utiles"
            titre="Glossaire"
            elements={blocsGlossaire(livre.glossaire)}
          />
          <Partie
            id="conclusion"
            collecte={collecte}
            etiquette="Pour finir"
            titre="Pour conclure"
            elements={
              livre.conclusion === ""
                ? []
                : [
                    <T key="c" style={s.conclusion}>
                      {txt(livre.conclusion)}
                    </T>,
                  ]
            }
          />
        </Page>
      )}

      {/* 4e de couverture : ni en-tête ni pied paginé */}
      <Page size="A4" style={s.pageDos}>
        <Svg width={mm(210)} height={mm(297)} viewBox="0 0 210 297" style={s.fondPage}>
          {defsDecor()}
          <Rect x={0} y={0} width={210} height={297} fill="url(#d7nuit)" />
          {portail(164, 273, 0.6, true)}
          {portail(122, 273, 0.38, false)}
          <Rect x={0} y={273} width={210} height={24} fill={C.nuit} />
        </Svg>
        <View style={s.contenuDos}>
          <View style={{ marginBottom: mm(8) }}>
            <Logo largeur={mm(40)} />
            <T style={[s.enteteSlogan, { color: C.clair, fontSize: 11, marginTop: mm(3) }]}>
              {SLOGAN_AXION_COURT}
            </T>
          </View>
          {livre.resume.length > 0 && (
            <View style={{ marginBottom: mm(8) }}>
              <T style={[s.etiquette, { color: C.clair }]}>Dans ce guide</T>
              {livre.resume.map((r, i) => (
                <View key={i} style={s.puce}>
                  <View style={[s.pastille, { backgroundColor: C.safran }]} />
                  <T style={s.puceTexte}>{txt(r)}</T>
                </View>
              ))}
            </View>
          )}
          <T style={s.titreDos}>Pour aller plus loin</T>
          <T style={s.texteDos}>
            Vous voulez échanger sur votre situation ? Écrivez-nous ou prenez contact : nous vous
            répondons avec plaisir, partout en France.
          </T>
          <Link src={LIEN_CONTACT} style={s.boutonLien}>
            Contacter Axion-IA.com
          </Link>
          <T style={s.urlDos}>{LIEN_CONTACT}</T>
        </View>
        <View style={s.basCouv}>
          <View>
            <T style={{ fontWeight: 800 }}>{entite}</T>
            <T>{COORDONNEES_PUBLIQUES.contactEmail}</T>
          </View>
          <T>Partout en France</T>
        </View>
      </Page>
    </Document>
  );
}

export interface RenduLivre {
  pdf: Buffer;
  /** Nombre de pages de chaque passe : doit être identique (le sommaire ne change pas la pagination). */
  pagesPasse1: number;
  pagesPasse2: number;
  /** Numéros de page par repère (« ch0 », « faq »…). */
  numeros: Collecte;
}

const compterPages = (pdf: Buffer): number =>
  (pdf.toString("latin1").match(/\/Type\s*\/Page(?![A-Za-z])/g) ?? []).length;

/** Rendu en DEUX passes : la 1re note la page de chaque repère, la 2e imprime le sommaire avec ces numéros. */
export async function rendreLivrePdfDetail(
  livre: LivreAffichable,
  code: string,
): Promise<RenduLivre> {
  enregistrerPolicesDecor();
  const collecte1: Collecte = {};
  const passe1 = await enBuffer(
    <LivrePdf livre={livre} code={code} numeros={null} collecte={collecte1} />,
  );
  const numeros = { ...collecte1 };
  const collecte2: Collecte = {};
  const pdf = await enBuffer(
    <LivrePdf livre={livre} code={code} numeros={numeros} collecte={collecte2} />,
  );
  return { pdf, pagesPasse1: compterPages(passe1), pagesPasse2: compterPages(pdf), numeros };
}

export async function rendreLivrePdf(livre: LivreAffichable, code: string): Promise<Buffer> {
  return (await rendreLivrePdfDetail(livre, code)).pdf;
}
