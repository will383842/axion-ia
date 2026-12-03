/**
 * Rendu PDF d'un guide fabriqué (G3) — @react-pdf/renderer, charte de la marque, mise en page « magazine » :
 * couverture, sommaire, pages intérieures, page de fin. Texte seulement venant du corps ; la seule image est le
 * logo de la marque (PNG du dépôt). Date de création FIXE (rendu reproductible).
 * Chargé À L'APPEL par `fabrique-pdf.ts` (polices et moteur de rendu ne s'importent jamais au build).
 * NE PAS "use client" — rendu serveur exclusif.
 */
import React from "react";
import path from "node:path";
import { Document, Page, Text, View, Image, Link, StyleSheet } from "@react-pdf/renderer";
import { IDENTITE_LEGALE, COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { COULEURS_MARQUE as C } from "@/lib/brand/couleurs-marque";
// Plomberie PDF (polices enregistrées à l'import, nettoyage d'espaces) empruntée à `registre-pdf` : AUCUN import
// direct du domaine Qualiopi ici (garde `qualiopi:isolation-check`).
import { txt, enBuffer } from "@/features/conformite-rgpd/registre-pdf";
import type { ContenuGuide, SectionGuide } from "./fabrique-pdf";

const SERIF = "Fraunces";
const SANS = "Manrope";
const MARGE = 56;
const LOGO = path.join(process.cwd(), "public", "logo-axion-ia.png");
/** Page de contact existante du site (jamais la réservation payante). */
export const LIEN_CONTACT = "https://axion-ia.com/fr/contact";

// Pas de coupure de mot en fin de ligne (« con-tact »). Réglé sur chaque texte du guide, jamais
// globalement : le réglage global de @react-pdf toucherait aussi les factures et documents Qualiopi.
const SANS_COUPURE = (mot: string): string[] => [mot];

const s = StyleSheet.create({
  // Couverture
  pageCouv: { backgroundColor: C.bg, fontFamily: SANS, color: C.fg },
  bandeau: {
    backgroundColor: C.terracotta,
    height: 330,
    paddingHorizontal: MARGE,
    paddingTop: 64,
    justifyContent: "space-between",
    paddingBottom: 44,
  },
  logoRond: {
    width: 92,
    height: 92,
    borderRadius: 46,
    overflow: "hidden",
    backgroundColor: "#ffffff",
  },
  logoImg: { width: 92, height: 92 },
  surtitre: {
    fontSize: 11,
    letterSpacing: 3,
    textTransform: "uppercase",
    color: "#ffffff",
    fontWeight: "bold",
  },
  filet: { width: 56, height: 3, backgroundColor: C.terracotta, marginBottom: 26 },
  corpsCouv: { paddingHorizontal: MARGE, paddingTop: 64, flexGrow: 1 },
  titreCouv: { fontFamily: SERIF, fontSize: 34, lineHeight: 1.2, color: C.fg, marginBottom: 22 },
  sousTitre: { fontSize: 13, lineHeight: 1.6, color: C["fg-soft"], maxWidth: 400 },
  pied: {
    position: "absolute",
    bottom: 40,
    left: MARGE,
    right: MARGE,
    borderTopWidth: 1,
    borderTopColor: C["border-strong"],
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 9,
    color: C["fg-soft"],
  },
  // Pages intérieures
  page: {
    backgroundColor: C.bg,
    fontFamily: SANS,
    color: C.fg,
    paddingTop: 70,
    paddingBottom: 72,
    paddingHorizontal: MARGE,
  },
  entete: {
    position: "absolute",
    top: 28,
    left: MARGE,
    right: MARGE,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: C["border-strong"],
    fontSize: 8.5,
    color: C["fg-soft"],
  },
  piedPage: {
    position: "absolute",
    bottom: 28,
    left: MARGE,
    right: MARGE,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8.5,
    color: C["fg-soft"],
  },
  // Sommaire
  titreSommaire: { fontFamily: SERIF, fontSize: 28, color: C.fg, marginBottom: 28 },
  ligneSommaire: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: C["border-strong"],
  },
  numSommaire: { width: 44, fontFamily: SERIF, fontSize: 18, color: C.terracotta },
  texteSommaire: { flex: 1, fontSize: 13, lineHeight: 1.4, color: C.fg },
  // Sections
  enteteSection: { marginTop: 22, marginBottom: 14 },
  grandNum: { fontFamily: SERIF, fontSize: 46, lineHeight: 1, color: C.terracotta },
  titreSection: {
    fontFamily: SERIF,
    fontSize: 21,
    lineHeight: 1.25,
    color: C.fg,
    marginTop: 6,
  },
  paragraphe: { fontSize: 10.5, lineHeight: 1.6, color: C.fg, marginBottom: 10 },
  encadre: {
    marginTop: 8,
    marginBottom: 14,
    backgroundColor: C["sand-deep"],
    borderLeftWidth: 4,
    borderLeftColor: C.terracotta,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  encadreTitre: {
    fontSize: 9,
    letterSpacing: 2,
    textTransform: "uppercase",
    fontWeight: "bold",
    color: C["terracotta-deep"],
    marginBottom: 8,
  },
  puce: { flexDirection: "row", marginBottom: 6 },
  pastille: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: C.terracotta,
    marginTop: 5,
    marginRight: 10,
  },
  puceTexte: { flex: 1, fontSize: 10.5, lineHeight: 1.55, color: C.fg },
  // Fin
  titreFin: { fontFamily: SERIF, fontSize: 30, color: C.fg, marginBottom: 20 },
  texteFin: { fontSize: 13, lineHeight: 1.6, color: C.fg, marginBottom: 26, maxWidth: 420 },
  boutonLien: {
    alignSelf: "flex-start",
    backgroundColor: C.terracotta,
    color: "#ffffff",
    fontWeight: "bold",
    fontSize: 12,
    paddingVertical: 12,
    paddingHorizontal: 22,
    textDecoration: "none",
    marginBottom: 14,
  },
  urlFin: { fontSize: 10, color: C["fg-soft"], marginBottom: 36 },
  coord: { fontSize: 11, lineHeight: 1.7, color: C.fg },
});

const DATE_FIXE = new Date("2026-01-01T00:00:00Z");

/** Deux chiffres : 01, 02… */
const num = (i: number) => String(i + 1).padStart(2, "0");

/** Sous-titre : début du premier paragraphe, coupé au mot (≤ 150 caractères), jamais au milieu d'un mot. */
export function sousTitreCouverture(contenu: ContenuGuide): string {
  const p = txt(contenu.sections[0]?.paragraphes[0] ?? "")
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

function SectionBloc({ section, i }: { section: SectionGuide; i: number }) {
  const [premier, ...suite] = section.paragraphes;
  return (
    <View>
      {/* Titre + premier paragraphe indissociables : jamais de titre orphelin en bas de page. */}
      <View wrap={false}>
        <View style={s.enteteSection}>
          <Text hyphenationCallback={SANS_COUPURE} style={s.grandNum}>
            {num(i)}
          </Text>
          <Text hyphenationCallback={SANS_COUPURE} style={s.titreSection}>
            {txt(section.titre)}
          </Text>
        </View>
        {premier !== undefined && (
          <Text hyphenationCallback={SANS_COUPURE} style={s.paragraphe}>
            {txt(premier)}
          </Text>
        )}
      </View>
      {suite.map((p, j) => (
        <Text
          hyphenationCallback={SANS_COUPURE}
          key={j}
          style={s.paragraphe}
          orphans={3}
          widows={3}
        >
          {txt(p)}
        </Text>
      ))}
      {section.puces.length > 0 && (
        <View style={s.encadre} wrap={false}>
          <Text hyphenationCallback={SANS_COUPURE} style={s.encadreTitre}>
            À retenir
          </Text>
          {section.puces.map((p, j) => (
            <View key={j} style={s.puce}>
              <View style={s.pastille} />
              <Text hyphenationCallback={SANS_COUPURE} style={s.puceTexte}>
                {txt(p)}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

export function GuidePdf({ contenu }: { contenu: ContenuGuide }) {
  const entite = txt(IDENTITE_LEGALE.legalName);
  const sousTitre = sousTitreCouverture(contenu);
  const enteteFixe = (
    <>
      <Text hyphenationCallback={SANS_COUPURE} style={s.entete} fixed>
        {txt(contenu.titre)}
      </Text>
      <View style={s.piedPage} fixed>
        <Text hyphenationCallback={SANS_COUPURE}>Axion IA</Text>
        <Text
          hyphenationCallback={SANS_COUPURE}
          render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`}
        />
      </View>
    </>
  );
  return (
    <Document
      title={txt(contenu.titre)}
      author={IDENTITE_LEGALE.legalName}
      creator={IDENTITE_LEGALE.legalName}
      producer={IDENTITE_LEGALE.legalName}
      creationDate={DATE_FIXE}
      modificationDate={DATE_FIXE}
    >
      {/* Couverture */}
      <Page size="A4" style={s.pageCouv}>
        <View style={s.bandeau}>
          <View style={s.logoRond}>
            {/* eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf, pas un <img> HTML */}
            <Image src={LOGO} style={s.logoImg} />
          </View>
          <Text hyphenationCallback={SANS_COUPURE} style={s.surtitre}>
            Guide pratique
          </Text>
        </View>
        <View style={s.corpsCouv}>
          <View style={s.filet} />
          <Text hyphenationCallback={SANS_COUPURE} style={s.titreCouv}>
            {txt(contenu.titre)}
          </Text>
          {sousTitre !== "" && (
            <Text hyphenationCallback={SANS_COUPURE} style={s.sousTitre}>
              {sousTitre}
            </Text>
          )}
        </View>
        <View style={s.pied}>
          <Text hyphenationCallback={SANS_COUPURE}>Axion IA</Text>
          <Text hyphenationCallback={SANS_COUPURE}>Partout en France</Text>
        </View>
      </Page>

      {/* Sommaire */}
      <Page size="A4" style={s.page}>
        {enteteFixe}
        <Text hyphenationCallback={SANS_COUPURE} style={s.titreSommaire}>
          Sommaire
        </Text>
        {contenu.sections.map((sec, i) => (
          <View key={i} style={s.ligneSommaire} wrap={false}>
            <Text hyphenationCallback={SANS_COUPURE} style={s.numSommaire}>
              {num(i)}
            </Text>
            <Text hyphenationCallback={SANS_COUPURE} style={s.texteSommaire}>
              {txt(sec.titre)}
            </Text>
          </View>
        ))}
      </Page>

      {/* Pages intérieures */}
      <Page size="A4" style={s.page}>
        {enteteFixe}
        {contenu.sections.map((sec, i) => (
          <SectionBloc key={i} section={sec} i={i} />
        ))}
      </Page>

      {/* Page de fin */}
      <Page size="A4" style={s.page}>
        {enteteFixe}
        <View style={{ marginTop: 120 }}>
          <View style={s.filet} />
          <Text hyphenationCallback={SANS_COUPURE} style={s.titreFin}>
            Aller plus loin
          </Text>
          <Text hyphenationCallback={SANS_COUPURE} style={s.texteFin}>
            Vous voulez échanger sur votre situation ? Écrivez-nous ou prenez contact : nous vous
            répondons avec plaisir, partout en France.
          </Text>
          <Link src={LIEN_CONTACT} style={s.boutonLien} hyphenationCallback={SANS_COUPURE}>
            Contacter Axion IA
          </Link>
          <Text hyphenationCallback={SANS_COUPURE} style={s.urlFin}>
            {LIEN_CONTACT}
          </Text>
          <Text hyphenationCallback={SANS_COUPURE} style={s.coord}>
            {entite}
          </Text>
          <Text hyphenationCallback={SANS_COUPURE} style={s.coord}>
            {COORDONNEES_PUBLIQUES.contactEmail}
          </Text>
        </View>
      </Page>
    </Document>
  );
}

export async function rendreGuidePdf(contenu: ContenuGuide): Promise<Buffer> {
  return enBuffer(<GuidePdf contenu={contenu} />);
}
