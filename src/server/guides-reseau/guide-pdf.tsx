/**
 * Rendu PDF d'un guide fabriqué (G3) — @react-pdf/renderer, au dessin accepté (famille de la charte v3,
 * REFONTE-525) : couverture ivoire à bas « nuit » et arches, sommaire, pages intérieures à en-tête et numéros,
 * page de fin. Texte seulement venant du corps ; la seule image est le logo de la marque (PNG du dépôt). Date de
 * création FIXE (rendu reproductible). Un PDF déjà fabriqué et rangé n'est jamais refait.
 * Chargé À L'APPEL par `fabrique-pdf.ts` (polices et moteur de rendu ne s'importent jamais au build).
 * NE PAS "use client" — rendu serveur exclusif.
 */
import React from "react";
import {
  Document,
  Page,
  Text,
  View,
  Link,
  Svg,
  Path,
  Circle,
  Rect,
  StyleSheet,
} from "@react-pdf/renderer";
import { IDENTITE_LEGALE, COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { SLOGAN_AXION_COURT } from "@/lib/marque/slogan";
import {
  C,
  Logo,
  SANS,
  SANS_COUPURE,
  SERIF,
  couperAuMot,
  defsDecor,
  enregistrerPolicesDecor,
  mm,
  portail,
  vague,
} from "@/lib/pdf/decor-2027";
// Plomberie PDF (nettoyage d'espaces, mise en tampon) empruntée à `registre-pdf` : AUCUN import direct du
// domaine Qualiopi ici (garde `qualiopi:isolation-check`).
import { txt as nettoyer, enBuffer } from "@/features/conformite-rgpd/registre-pdf";
import type { ContenuGuide, SectionGuide } from "./fabrique-pdf";

const MARGE = mm(16);
/** Page de contact existante du site (jamais la réservation payante). */
export const LIEN_CONTACT = "https://axion-ia.com/fr/contact";

/** Ponctuation double : jamais seule en début de ligne (espace insécable, mêmes mots). */
const txt = (v: string): string =>
  nettoyer(v)
    .replace(/ ([?!:;»])/g, "\u00a0$1")
    .replace(/« /g, "«\u00a0");

/** Texte sans coupure de mot. Réglé ici, jamais globalement (cela toucherait les factures et documents). */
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
  corpsCouv: { position: "absolute", top: mm(48), left: mm(18), width: mm(174) },
  surtitre: { fontSize: 14, fontWeight: 800, color: C.framboise, marginBottom: mm(3) },
  titreCouv: { fontWeight: 800, letterSpacing: -1.2, lineHeight: 1.12, color: C.texte },
  sousTitre: {
    fontSize: 13,
    fontWeight: 700,
    lineHeight: 1.45,
    color: C.doux,
    marginTop: mm(6),
    maxWidth: mm(158),
  },
  basCouv: {
    position: "absolute",
    left: mm(18),
    right: mm(18),
    bottom: mm(8),
    borderTopWidth: 0.85,
    borderTopColor: C.clair,
    paddingTop: mm(2.5),
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    color: C.clair,
  },
  // Pages intérieures
  page: {
    backgroundColor: C.fond,
    fontFamily: SANS,
    fontSize: 10.5,
    lineHeight: 1.45,
    color: C.texte,
    paddingTop: mm(34),
    paddingBottom: mm(22),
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
    width: mm(30),
    textAlign: "right",
    fontWeight: 800,
    color: C.texte,
    lineHeight: 0,
    paddingBottom: 3,
  },
  // Sommaire
  titreSommaire: {
    fontSize: 28,
    fontWeight: 800,
    letterSpacing: -0.8,
    lineHeight: 1.15,
    marginBottom: mm(6),
  },
  ligneSommaire: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: mm(3),
    borderBottomWidth: 0.85,
    borderBottomColor: C.filet,
  },
  numSommaire: {
    width: mm(15),
    fontSize: 18,
    fontWeight: 800,
    lineHeight: 1.3,
    color: C.framboise,
  },
  texteSommaire: { flex: 1, fontSize: 13, fontWeight: 700, lineHeight: 1.3 },
  // Sections
  enteteSection: { flexDirection: "row", alignItems: "center", marginBottom: mm(4) },
  grandNum: {
    width: mm(30),
    fontSize: 46,
    fontWeight: 800,
    letterSpacing: -2,
    lineHeight: 1.1,
    color: C.framboise,
  },
  titreSection: { flex: 1, fontSize: 21, fontWeight: 800, letterSpacing: -0.6, lineHeight: 1.2 },
  accent: {
    fontFamily: SERIF,
    fontStyle: "italic",
    fontWeight: 400,
    letterSpacing: 0,
    color: C.brique,
  },
  paragraphe: { fontSize: 10.5, lineHeight: 1.6, marginBottom: mm(3) },
  encadre: {
    marginTop: mm(1),
    marginBottom: mm(4),
    backgroundColor: C.pecheClaire,
    borderRadius: mm(4.5),
    paddingVertical: mm(4),
    paddingHorizontal: mm(5),
  },
  // L'encadré en deux morceaux jointifs : aucun arrondi ni marge à la jonction.
  encadreHaut: {
    marginBottom: 0,
    paddingBottom: 0,
    borderBottomLeftRadius: 0,
    borderBottomRightRadius: 0,
  },
  encadreSuite: {
    marginTop: 0,
    paddingTop: 0,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
  },
  encadreTitre: { fontSize: 12, fontWeight: 800, color: C.briqueProfonde, marginBottom: mm(2) },
  puce: { flexDirection: "row", marginBottom: mm(1.6) },
  puceTexte: { flex: 1, fontSize: 10.5, lineHeight: 1.5, marginLeft: mm(2.6) },
  separation: { height: mm(5) },
  // Fin
  carteFin: {
    marginTop: mm(28),
    backgroundColor: C.prune,
    borderRadius: mm(6),
    paddingVertical: mm(12),
    paddingHorizontal: mm(10),
  },
  titreFin: {
    fontSize: 30,
    fontWeight: 800,
    letterSpacing: -0.8,
    lineHeight: 1.2,
    color: C.clair,
    marginBottom: mm(4),
  },
  texteFin: {
    fontSize: 13,
    lineHeight: 1.6,
    color: C.clair,
    marginBottom: mm(7),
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
  urlFin: { fontSize: 10, color: C.clair, marginBottom: mm(8) },
  coord: { fontSize: 11, lineHeight: 1.7, color: C.clair },
});

const DATE_FIXE = new Date("2026-01-01T00:00:00Z");

/** Deux chiffres : 01, 02… */
const num = (i: number) => String(i + 1).padStart(2, "0");

/** Sous-titre : début du premier paragraphe, coupé au mot (≤ 150 caractères), jamais au milieu d'un mot. */
export function sousTitreCouverture(contenu: ContenuGuide): string {
  const p = nettoyer(contenu.sections[0]?.paragraphes[0] ?? "")
    .replace(/\s+/g, " ")
    .trim();
  if (p === "—" || p === "") return "";
  const MAX = 150;
  if (p.length <= MAX) return p;
  const coupe = p.slice(0, MAX + 1);
  const dernierEspace = coupe.lastIndexOf(" ");
  const base = (dernierEspace > 40 ? coupe.slice(0, dernierEspace) : p.slice(0, MAX)).replace(
    /[\s,;:.\-–—]+$/u,
    "",
  );
  return `${base}…`;
}

/** Taille du titre de couverture : il reste dans la moitié haute jusqu'à 120 caractères. */
function tailleTitre(titre: string): number {
  return titre.length <= 40 ? 44 : titre.length <= 75 ? 36 : 28;
}

/** Un style react-pdf. */
type Style = NonNullable<Parameters<typeof StyleSheet.create>[0][string]>;

/** Titre avec un mot en Fraunces italique (mêmes mots, même ordre). */
function TitreAccent({ style, texte }: { style: Style | Style[]; texte: string }) {
  const [avant, mot, apres] = couperAuMot(texte);
  return (
    <T style={style}>
      {avant}
      {mot === "" ? null : <Text style={s.accent}>{mot}</Text>}
      {apres}
    </T>
  );
}

/** Bas « nuit » de la couverture : arches de la marque et formes, sans aucun texte. */
function FondCouverture() {
  return (
    <Svg width={mm(210)} height={mm(297)} viewBox="0 0 210 297" style={s.fondPage}>
      {defsDecor()}
      <Path d="M0 176A24 24 0 0 1 24 152H210V297H0Z" fill="url(#d7nuit)" />
      {portail(148, 275, 1.05, true)}
      {portail(76, 275, 0.62, false)}
      {vague(108, 170, C.clair, 1.2)}
      {vague(114, 177, C.safran, 1.2)}
      <Circle cx={26} cy={258} r={3} fill={C.safran} />
      <Rect
        x={36}
        y={182}
        width={8}
        height={8}
        rx={1.4}
        fill={C.brique}
        stroke={C.clair}
        strokeWidth={0.7}
      />
      <Path d="M24 214l6 2-5 4z" fill={C.anis} stroke={C.clair} strokeWidth={0.7} />
      <Rect x={0} y={275} width={210} height={22} fill={C.nuit} />
    </Svg>
  );
}

/** En-tête (logo, titre, slogan, arches sur un filet brique) et pied paginé des pages intérieures. */
function Cadre({ titre }: { titre: string }) {
  return (
    <>
      <View style={{ position: "absolute", top: 0, left: 0, width: mm(210), height: mm(29) }} fixed>
        <Svg width={mm(210)} height={mm(29)} viewBox="0 0 210 29">
          {defsDecor()}
          <Rect x={0} y={26} width={210} height={1.3} fill="url(#d7br)" />
          {portail(186, 26, 0.17, true)}
          {portail(171.5, 26, 0.12, false)}
        </Svg>
        <View style={{ position: "absolute", left: MARGE, top: mm(8) }}>
          <Logo largeur={mm(28)} />
        </View>
        <View style={{ position: "absolute", left: mm(49), top: mm(7), width: mm(112) }}>
          <T style={s.enteteTitre}>{titre}</T>
          <T style={s.enteteSlogan}>{SLOGAN_AXION_COURT}</T>
        </View>
      </View>
      <View style={s.pied} fixed>
        <T>Axion-IA.com</T>
        <Text
          style={s.piedNumero}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
          fixed
        />
      </View>
    </>
  );
}

function Puce({ texte }: { texte: string }) {
  return (
    <View style={s.puce}>
      <Svg width={mm(4)} height={mm(4)} viewBox="0 0 20 20" style={{ marginTop: 2 }}>
        <Circle cx={10} cy={10} r={9.6} fill={C.vert} />
        <Path
          d="M5.5 10.4l3 3 6-6.4"
          fill="none"
          stroke={C.papier}
          strokeWidth={2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </Svg>
      <T style={s.puceTexte}>{txt(texte)}</T>
    </View>
  );
}

function SectionBloc({ section, i }: { section: SectionGuide; i: number }) {
  const [premier, ...suite] = section.paragraphes;
  const [premierePuce, ...autresPuces] = section.puces;
  return (
    <>
      {/*
        Titre et premier paragraphe indissociables : jamais de titre seul en bas de page. Le bloc est
        BORNÉ par le schéma (titre 120, paragraphe 1 500 caractères, aucun retour à la ligne) : il tient
        toujours dans une page.
      */}
      <View wrap={false}>
        <View style={s.enteteSection}>
          <T style={s.grandNum}>{num(i)}</T>
          <TitreAccent style={s.titreSection} texte={txt(section.titre)} />
        </View>
        {premier !== undefined && <T style={s.paragraphe}>{txt(premier)}</T>}
      </View>
      {suite.map((p, j) => (
        <T key={j} style={s.paragraphe} orphans={3} widows={3}>
          {txt(p)}
        </T>
      ))}
      {premierePuce !== undefined && (
        <>
          {/* « À retenir » reste avec sa première puce (300 caractères au plus). */}
          <View style={[s.encadre, autresPuces.length > 0 ? s.encadreHaut : {}]} wrap={false}>
            <T style={s.encadreTitre}>À retenir</T>
            <Puce texte={premierePuce} />
          </View>
          {autresPuces.length > 0 && (
            <View style={[s.encadre, s.encadreSuite]}>
              {autresPuces.map((p, j) => (
                <View key={j} wrap={false}>
                  <Puce texte={p} />
                </View>
              ))}
            </View>
          )}
        </>
      )}
      <View style={s.separation} />
    </>
  );
}

export function GuidePdf({ contenu }: { contenu: ContenuGuide }) {
  enregistrerPolicesDecor();
  const titre = txt(contenu.titre);
  const entite = txt(IDENTITE_LEGALE.legalName);
  const sousTitre = txt(sousTitreCouverture(contenu));
  return (
    <Document
      title={nettoyer(contenu.titre)}
      author={IDENTITE_LEGALE.legalName}
      creator={IDENTITE_LEGALE.legalName}
      producer={IDENTITE_LEGALE.legalName}
      creationDate={DATE_FIXE}
      modificationDate={DATE_FIXE}
    >
      {/* Couverture */}
      <Page size="A4" style={s.pageCouv}>
        <FondCouverture />
        <View style={s.marque}>
          <Logo largeur={mm(45)} />
          <T style={s.slogan}>{SLOGAN_AXION_COURT}</T>
        </View>
        <View style={s.corpsCouv}>
          <T style={s.surtitre}>Guide pratique</T>
          <TitreAccent style={[s.titreCouv, { fontSize: tailleTitre(titre) }]} texte={titre} />
          {sousTitre !== "" && <T style={s.sousTitre}>{sousTitre}</T>}
        </View>
        <View style={s.basCouv}>
          <T>Axion-IA.com</T>
          <T>Partout en France</T>
        </View>
      </Page>

      {/* Sommaire */}
      <Page size="A4" style={s.page}>
        <Cadre titre={titre} />
        <T style={s.titreSommaire}>Sommaire</T>
        {contenu.sections.map((sec, i) => (
          <View key={i} style={s.ligneSommaire} wrap={false}>
            <T style={s.numSommaire}>{num(i)}</T>
            <T style={s.texteSommaire}>{txt(sec.titre)}</T>
          </View>
        ))}
      </Page>

      {/* Pages intérieures */}
      <Page size="A4" style={s.page}>
        <Cadre titre={titre} />
        {contenu.sections.map((sec, i) => (
          <SectionBloc key={i} section={sec} i={i} />
        ))}
      </Page>

      {/* Page de fin */}
      <Page size="A4" style={s.page}>
        <Cadre titre={titre} />
        <View style={s.carteFin} wrap={false}>
          <T style={s.titreFin}>Aller plus loin</T>
          <T style={s.texteFin}>
            Vous voulez échanger sur votre situation{"\u00a0"}? Écrivez-nous ou prenez contact
            {"\u00a0"}: nous vous répondons avec plaisir, partout en France.
          </T>
          <Link src={LIEN_CONTACT} style={s.boutonLien}>
            Contacter Axion-IA.com
          </Link>
          <T style={s.urlFin}>{LIEN_CONTACT}</T>
          <T style={s.coord}>{entite}</T>
          <T style={s.coord}>{COORDONNEES_PUBLIQUES.contactEmail}</T>
        </View>
      </Page>
    </Document>
  );
}

export async function rendreGuidePdf(contenu: ContenuGuide): Promise<Buffer> {
  enregistrerPolicesDecor();
  return enBuffer(<GuidePdf contenu={contenu} />);
}
