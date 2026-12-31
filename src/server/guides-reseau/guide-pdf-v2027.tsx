/**
 * Rendu PDF d'un guide fabriqué en charte v2 (refonte 2027, lot P6c).
 *
 * Même texte que `guide-pdf.tsx` : titre, sous-titre de couverture, sommaire, sections, encadrés
 * « À retenir », page « Aller plus loin », lien de contact et coordonnées sont repris tels quels, et le
 * sous-titre et le lien viennent de l'ancien module (importés, jamais recopiés). Seul l'habillage change :
 * couverture mocha au logo officiel, en-tête et pied de la charte v2 (« Axion-IA.com · raison sociale ·
 * Page X / Y »), titres en Manrope 800, aucun bleu. Date de création FIXE (rendu stable (pages et texte)).
 *
 * ⛔ Non émis : `fabrique-pdf.ts` (PR #2013) n'est pas touché et rien n'importe ce fichier hors tests ;
 * la bascule (PB) se fait derrière `PDF_V2027["cgv-guides"]`. Lecture seule de `guide-pdf.tsx`.
 * Jamais « apporteur d'affaires » : le guide s'adresse à un client ou un prospect.
 *
 * Plomberie PDF (`enBuffer`) empruntée à `registre-pdf`, comme l'ancien rendu.
 * NE PAS "use client" — rendu serveur exclusif.
 */
import React from "react";
import { Document, Link, StyleSheet, View } from "@react-pdf/renderer";
import { Text } from "@/server/qualiopi/documents/charte/v2/texte";
import { IDENTITE_LEGALE, COORDONNEES_PUBLIQUES } from "@/lib/identite-legale-ssot";
import { enBuffer, txt } from "@/features/conformite-rgpd/registre-pdf";
import { NDA_NUMERO } from "@/server/qualiopi/legal/legal-mentions";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_TYPO as T,
  Encadre,
  ListePuces,
  PageCharte,
  PageCouverture,
  Titre,
} from "@/server/qualiopi/documents/charte/v2";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { paginationSurUneLigne } from "@/server/qualiopi/documents/templates/v2027/pied-2027";
import type { ContenuGuide, SectionGuide } from "./fabrique-pdf";
import { LIEN_CONTACT, sousTitreCouverture } from "./guide-pdf";

export { LIEN_CONTACT, sousTitreCouverture };

// Pas de coupure de mot en fin de ligne (« con-tact »). Réglé sur chaque texte du guide, jamais
// globalement : le réglage global de @react-pdf toucherait aussi les factures et documents Qualiopi.
const SANS_COUPURE = (mot: string): string[] => [mot];

const s = StyleSheet.create({
  couvertureBas: { marginTop: 18 },
  couvertureLieu: { fontSize: T.libelle.taille, color: C.sableProfond },
  titreSommaire: { marginBottom: 10 },
  ligneSommaire: {
    flexDirection: "row",
    alignItems: "baseline",
    paddingVertical: 9,
    borderBottomWidth: 0.85,
    borderBottomColor: C.sableProfond,
  },
  numSommaire: { width: 36, fontSize: 14, fontWeight: T.graisses.extra, color: C.briqueProfonde },
  texteSommaire: { flex: 1, fontSize: 12, lineHeight: 1.4, color: C.texte },
  enteteSection: { marginTop: 16, marginBottom: 6 },
  grandNum: { fontSize: 30, fontWeight: T.graisses.extra, lineHeight: 1, color: C.briqueProfonde },
  paragraphe: {
    fontSize: T.corps.taille,
    lineHeight: 1.55,
    color: C.texte,
    marginBottom: 7,
  },
  filet: { width: 40, height: 3, backgroundColor: C.brique, marginBottom: 14 },
  texteFin: {
    fontSize: 12,
    lineHeight: 1.55,
    color: C.texte,
    marginBottom: 18,
    maxWidth: 420,
  },
  boutonLien: {
    alignSelf: "flex-start",
    backgroundColor: C.briqueProfonde,
    color: C.papier,
    fontWeight: T.graisses.extra,
    fontSize: 11,
    paddingVertical: 9,
    paddingHorizontal: 18,
    textDecoration: "none",
    marginBottom: 10,
  },
  urlFin: { fontSize: T.libelle.taille, color: C.doux, marginBottom: 24 },
  coord: { fontSize: 10.5, lineHeight: 1.7, color: C.texte },
});

const DATE_FIXE = new Date("2026-01-01T00:00:00Z");

/** Deux chiffres : 01, 02… */
const num = (i: number) => String(i + 1).padStart(2, "0");

/** Identité du cadre sans lecture de base : source unique des mentions légales, NDA lu du SSOT (le texte des CGV l'affirme), sans Qualiopi. */
export function identiteStatiqueGuide(): OrganismeIdentite {
  const i = IDENTITE_LEGALE;
  const adresse = `${i.rue}, ${i.complement}, ${i.codePostal} ${i.ville}, ${i.pays}`;
  return {
    raisonSociale: i.legalName,
    nda: NDA_NUMERO,
    qualiopi: "",
    siret: i.siret,
    adresseSiege: adresse,
    adresseExercice: adresse,
    email: COORDONNEES_PUBLIQUES.contactEmail,
    telephone: "",
    site: "https://axion-ia.com",
  };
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
          <Titre niveau={2}>{txt(section.titre)}</Titre>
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
        <Encadre titre="À retenir">
          <ListePuces items={section.puces.map((p) => txt(p))} />
        </Encadre>
      )}
    </View>
  );
}

/** Fonction PURE (aucun hook) : `collect-pdf-text` l'invoque directement. */
export function GuidePdf2027({
  contenu,
  identite = identiteStatiqueGuide(),
}: {
  contenu: ContenuGuide;
  identite?: OrganismeIdentite;
}) {
  const entite = txt(IDENTITE_LEGALE.legalName);
  const sousTitre = sousTitreCouverture(contenu);
  const titre = txt(contenu.titre);
  // Le guide actuel ne montre ni code ni version : aucun numéro n'est ajouté.
  const numero = "";
  return (
    <Document
      title={titre}
      author={IDENTITE_LEGALE.legalName}
      creator={IDENTITE_LEGALE.legalName}
      producer={IDENTITE_LEGALE.legalName}
      creationDate={DATE_FIXE}
      modificationDate={DATE_FIXE}
    >
      {/* Couverture */}
      <PageCouverture
        docTitle={titre}
        docNumber={numero}
        identite={identite}
        eyebrow="Guide pratique"
        {...(sousTitre !== "" ? { sousTitre } : {})}
      >
        <View style={s.couvertureBas}>
          <Text hyphenationCallback={SANS_COUPURE} style={s.couvertureLieu}>
            Partout en France
          </Text>
        </View>
      </PageCouverture>

      {/* Sommaire */}
      <PageCharte docTitle="Guide pratique" docNumber={numero} identite={identite} eyebrow={titre}>
        <View style={s.titreSommaire}>
          <Titre niveau={1}>Sommaire</Titre>
        </View>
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
      </PageCharte>

      {/* Pages intérieures */}
      <PageCharte docTitle="Guide pratique" docNumber={numero} identite={identite} eyebrow={titre}>
        {contenu.sections.map((sec, i) => (
          <SectionBloc key={i} section={sec} i={i} />
        ))}
      </PageCharte>

      {/* Page de fin */}
      <PageCharte docTitle="Guide pratique" docNumber={numero} identite={identite} eyebrow={titre}>
        <View style={{ marginTop: 90 }}>
          <View style={s.filet} />
          <Titre niveau={1}>Aller plus loin</Titre>
          <Text hyphenationCallback={SANS_COUPURE} style={s.texteFin}>
            Vous voulez échanger sur votre situation ? Écrivez-nous ou prenez contact : nous vous
            répondons avec plaisir, partout en France.
          </Text>
          <Link src={LIEN_CONTACT} style={s.boutonLien}>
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
      </PageCharte>
    </Document>
  );
}

export async function rendreGuidePdf2027(
  contenu: ContenuGuide,
  identite?: OrganismeIdentite,
): Promise<Buffer> {
  return enBuffer(
    paginationSurUneLigne(
      <GuidePdf2027 contenu={contenu} {...(identite ? { identite } : {})} />,
      (identite ?? identiteStatiqueGuide()).raisonSociale,
    ),
  );
}
