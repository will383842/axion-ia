/**
 * Blocs communs aux pièces « attestations » en charte v2 (refonte 2027, lot P4).
 *
 * Reprend, au style de `charte/v2`, les blocs que les gabarits actuels tirent de
 * `templates/charte-documents-formation.tsx` (charte v1, bleue) et de `base-layout.tsx` : phrase
 * certificative, ligne de résultat, QR de vérification, cadre de signature et de cachet, encadré
 * d'avertissement, durée mise en avant, section, zone de signatures avec preuves.
 *
 * ⚠️ Aucun TEXTE n'est ajouté, retiré ni réécrit : chaque bloc imprime exactement les mêmes chaînes,
 * dans le même ordre, que son homologue actuel (`attestations-2027.spec.tsx` le vérifie pièce par
 * pièce). Seuls changent les couleurs (jetons de `charte/v2`, aucun bleu) et la mise en page.
 *
 * Fonctions PURES (aucun hook). Non importé par le code de production : seules les pièces v2027 et
 * leurs tests l'utilisent. NE PAS "use client".
 */

import React from "react";
import { Image, StyleSheet, View } from "@react-pdf/renderer";
import { GardeTitre } from "../../charte/v2/garde-titre";
import { Text } from "../../charte/v2/texte";
import { couperSansTiret } from "./composition-pieces";
import type { PreuveSignature } from "@/server/qualiopi/documents/base-layout";
import {
  CHARTE2_COULEURS as C,
  CHARTE2_ESPACES as E,
  CHARTE2_TYPO as T,
  Encadre,
  Titre,
} from "@/server/qualiopi/documents/charte/v2";
import { Carte, type Air } from "./page-2027";

const G = T.graisses;

/** Longueur, en lettres courantes, d'une adresse qui tient sur une ligne du bloc de vérification. */
const LARGEUR_ADRESSE = 64;

/** Longueur au-delà de laquelle une valeur ne tient pas proprement dans une demi-largeur. */
const VALEUR_COURTE = 40;

const s = StyleSheet.create({
  paragraphe: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 4,
  },
  ligneSignature: { marginBottom: 0 },
  phraseGrande: { fontSize: 12 },
  phraseSeule: { marginBottom: 0 },
  note: {
    fontSize: T.legende.taille,
    lineHeight: T.corps.interligne,
    color: C.doux,
    fontStyle: "italic",
    marginTop: 2,
  },
  resultat: {
    flexDirection: "row",
    paddingVertical: 4,
    borderBottomWidth: 0.6,
    borderBottomColor: C.sableProfond,
  },
  resultatLibelle: {
    width: 150,
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.doux,
  },
  resultatValeur: { flex: 1, fontSize: T.courant.taille, color: C.texte },
  resultatSerre: { paddingVertical: 2 },
  resultatMoyen: { paddingVertical: 2.5 },
  resultatAere: { paddingVertical: 3 },
  rangee: { flexDirection: "row" },
  moitie: { flex: 1 },
  entreMoities: { width: 12 },
  qr: { flexDirection: "row", alignItems: "flex-start" },
  qrImage: { width: 48, height: 48, marginRight: 10 },
  qrTexte: { flex: 1 },
  qrToken: {
    fontSize: T.legende.taille,
    fontFamily: "Inconsolata",
    color: C.texte,
    marginBottom: 2,
  },
  qrUrl: { fontSize: T.legende.taille, color: C.briqueProfonde },
  signature: { flexDirection: "row" },
  signatureEmpilee: { flexDirection: "column" },
  signatureCadre: {
    flex: 1,
    minHeight: 48,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderWidth: 0.85,
    borderColor: C.bordureForte,
    borderRadius: E.rayonCarte,
    backgroundColor: C.papier,
  },
  signatureCadreEmpile: {
    padding: 10,
    borderWidth: 0.85,
    borderColor: C.bordureForte,
    borderRadius: E.rayonCarte,
    backgroundColor: C.papier,
  },
  duree: {
    backgroundColor: C.peche,
    borderRadius: E.rayonTotal,
    paddingVertical: 4,
    paddingHorizontal: 13,
    marginBottom: 4,
  },
  dureeLigne: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  dureeLibelle: {
    fontSize: T.libelle.taille,
    fontWeight: G.grasse,
    color: C.briqueProfonde,
  },
  dureeValeur: { fontSize: T.montantTotal.taille, fontWeight: G.extra, color: C.texte },
  dureeNote: { fontSize: T.legende.taille, color: C.texte, fontStyle: "italic" },
  question: {
    fontSize: T.libelle.taille,
    color: C.doux,
    fontWeight: G.grasse,
    marginBottom: 2,
  },
  reponse: { fontSize: T.courant.taille, color: C.texte, marginBottom: 5 },
  niveauRow: { flexDirection: "row", marginBottom: 2 },
  niveauObjectif: { fontSize: T.courant.taille, color: C.texte, flex: 1, paddingRight: 8 },
  niveauValeur: { fontSize: T.courant.taille, color: C.texte, width: 150 },
  preuveNom: { fontSize: T.courant.taille, color: C.texte, marginBottom: 4 },
  preuveQualite: { fontSize: T.legende.taille, color: C.doux, marginBottom: 4 },
  preuveTrace: { height: 44, marginBottom: 4, objectFit: "contain", objectPositionX: "0%" },
  preuveMention: {
    fontSize: T.legende.taille,
    color: C.doux,
    fontStyle: "italic",
    marginBottom: 2,
  },
  preuveHorodatage: { fontSize: T.legende.taille, color: C.texte, marginTop: 2 },
  // 8 pt : jamais sous le plancher de la charte (l'actuelle imprime l'empreinte en 6 pt).
  preuveEmpreinte: { fontSize: T.legende.taille, color: C.doux, marginTop: 2 },
  approuve: { fontSize: T.legende.taille, fontStyle: "italic", color: C.doux, marginBottom: 4 },
  mentionSignature: {
    fontSize: T.legende.taille,
    color: C.doux,
    fontStyle: "italic",
    marginTop: 18,
  },
  titreSignature: {
    fontSize: T.titre3.taille,
    fontWeight: G.extra,
    color: C.texte,
    marginBottom: 3,
  },
});

/** Paragraphe de corps de texte. */
export function Paragraphe({
  gras = false,
  children,
}: {
  gras?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Text style={gras ? [s.paragraphe, { fontWeight: G.grasse }] : s.paragraphe}>{children}</Text>
  );
}

/** Note légale ou d'explication : petite, en italique. */
export function NoteLegale({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Text style={s.note}>{children}</Text>;
}

/** Carte sans titre qui porte une phrase de l'organisme (phrase certificative, mention légale). */
export function CartePhrase({
  phrase,
  note,
  grande = false,
  air = 2,
}: {
  air?: Air;
  phrase?: string;
  note?: string;
  grande?: boolean;
}): React.ReactElement {
  return (
    <Carte cadreEntier dense air={air}>
      {phrase ? (
        <Text style={[s.paragraphe, grande ? s.phraseGrande : {}, note ? {} : s.phraseSeule]}>
          {phrase}
        </Text>
      ) : null}
      {note ? <NoteLegale>{note}</NoteLegale> : null}
    </Carte>
  );
}

/** Deux blocs côte à côte, lus de gauche à droite (l'ordre du texte est celui d'une colonne). */
export function DeuxColonnes({
  gauche,
  droite,
  poids = 1,
  si,
}: {
  gauche: React.ReactNode;
  droite: React.ReactNode;
  /** Largeur de la colonne de droite, celle de gauche valant 1. */
  poids?: number;
  /** Valeurs des deux blocs : une seule trop longue et ils restent l'un sous l'autre. */
  si?: ReadonlyArray<string | undefined>;
}): React.ReactElement {
  if (si?.some((v) => (v ?? "").length > VALEUR_COURTE)) {
    return (
      <>
        {gauche}
        {droite}
      </>
    );
  }
  return (
    <View style={s.rangee}>
      <View style={s.moitie}>{gauche}</View>
      <View style={s.entreMoities} />
      <View style={{ flex: poids }}>{droite}</View>
    </View>
  );
}

/** Ligne libellé / valeur des résultats. */
export function LigneResultat({
  libelle,
  valeur,
  air = 2,
}: {
  air?: Air;
  libelle: string;
  valeur: string;
}): React.ReactElement {
  return (
    <View style={[s.resultat, AIR_RESULTAT[air]]} wrap={false}>
      <Text style={s.resultatLibelle}>{libelle}</Text>
      <Text style={s.resultatValeur}>{valeur}</Text>
    </View>
  );
}

const AIR_RESULTAT = [s.resultatSerre, s.resultatMoyen, s.resultatAere] as const;

/** Une adresse trop longue passe à la ligne après son dernier « / » : rien n'est ajouté ni coupé. */
function adresseSurDeuxLignes(url: string): string {
  const barre = url.lastIndexOf("/") + 1;
  if (url.length <= 80 || barre === 0) return url;
  return `${url.slice(0, barre)}\n${couperSansTiret(url.slice(barre), LARGEUR_ADRESSE)}`;
}

/** Bloc de vérification d'authenticité : QR (si fourni), jeton, adresse, phrase d'explication. */
export function BlocVerification({
  qrDataUrl,
  qrToken,
  url,
  explication,
  air = 2,
}: {
  air?: Air;
  qrDataUrl?: string | undefined;
  qrToken: string;
  url: string;
  explication: string;
}): React.ReactElement {
  return (
    <Carte cadreEntier titre="Vérification d'authenticité" insecable dense air={air}>
      <View style={s.qr}>
        {qrDataUrl ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer n'a pas d'attribut alt
          <Image src={qrDataUrl} style={s.qrImage} />
        ) : null}
        <View style={s.qrTexte}>
          {/* Une adresse ou un jeton plus larges que le bloc passent à la ligne, sans tiret ajouté. */}
          <Text style={s.qrToken}>{`Token : ${couperSansTiret(qrToken, LARGEUR_ADRESSE)}`}</Text>
          <Text style={s.qrUrl}>{adresseSurDeuxLignes(url)}</Text>
          <NoteLegale>{explication}</NoteLegale>
        </View>
      </View>
    </Carte>
  );
}

/** Carte « Signature et cachet » : un cadre de signature (lieu, date, signataire) et un cadre de cachet. */
export function CarteSignatureCachet({
  lignes,
  air = 2,
}: {
  lignes: string[];
  air?: Air;
}): React.ReactElement {
  return (
    <Carte cadreEntier titre="Signature et cachet" insecable dense air={air}>
      <View style={s.signature}>
        <View style={[s.signatureCadre, { flex: 2.6 }]}>
          {lignes.map((ligne, i) => (
            <Text key={i} style={[s.paragraphe, s.ligneSignature]}>
              {ligne}
            </Text>
          ))}
        </View>
        <View style={{ width: 10 }} />
        <View style={s.signatureCadre}>
          <Paragraphe>Cachet de l&apos;organisme</Paragraphe>
        </View>
      </View>
    </Carte>
  );
}

/** Encadré d'avertissement (ex. « Attestation partielle ») : pêche, liseré brique. */
export function EncadreAvertissement({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <Encadre titre={titre} variante="peche">
      {children}
    </Encadre>
  );
}

/** Bloc de durée mis en avant (certificat de réalisation). */
export function BlocDuree({
  libelle,
  valeur,
  note,
}: {
  libelle: string;
  valeur: string;
  note: string;
}): React.ReactElement {
  return (
    <View style={s.duree} wrap={false}>
      <View style={s.dureeLigne}>
        <Text style={s.dureeLibelle}>{libelle}</Text>
        <Text style={s.dureeValeur}>{valeur}</Text>
      </View>
      <Text style={s.dureeNote}>{note}</Text>
    </View>
  );
}

/** Section titrée (homologue de `DocSection`). */
export function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <>
      <GardeTitre />
      <Titre niveau={2}>{title}</Titre>
      {children}
    </>
  );
}

/** Question / réponse des pièces remplies ; sans réponse : « Non renseigné » (rien n'est déduit). */
export function Reponse({
  question,
  valeur,
}: {
  question: string;
  valeur: string | null;
}): React.ReactElement {
  return (
    <View>
      <Text style={s.question}>{question}</Text>
      <Text style={s.reponse}>{valeur ?? "Non renseigné"}</Text>
    </View>
  );
}

/** Ligne objectif / niveau déclaré (positionnement rempli). */
export function LigneNiveau({
  objectif,
  libelle,
}: {
  objectif: string;
  libelle: string;
}): React.ReactElement {
  return (
    <View style={s.niveauRow}>
      <Text style={s.niveauObjectif}>{objectif}</Text>
      <Text style={s.niveauValeur}>{libelle}</Text>
    </View>
  );
}

/** Texte « réponse » nu (utilisé pour le « Non renseigné » d'une liste vide). */
export function TexteReponse({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Text style={s.reponse}>{children}</Text>;
}

/** Paragraphe en gras posé dans l'en-tête d'une pièce (mention d'ouverture). */
export function MentionOuverture({ children }: { children: React.ReactNode }): React.ReactElement {
  return <Paragraphe gras>{children}</Paragraphe>;
}

// ------------------------------------------------------------
// Zone de signatures avec preuves (homologue de `SignatureZone`)
// ------------------------------------------------------------

function PreuveApposee({ preuve }: { preuve: PreuveSignature }): React.ReactElement {
  return (
    <View>
      <Text style={s.preuveNom}>{preuve.signataireNom}</Text>
      {preuve.signataireQualite ? (
        <Text style={s.preuveQualite}>{preuve.signataireQualite}</Text>
      ) : null}

      {preuve.imageSrc ? (
        // eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer n'a pas d'attribut alt
        <Image src={preuve.imageSrc} style={s.preuveTrace} />
      ) : preuve.imagePurgee === true ? (
        <Text style={s.preuveMention}>
          Image de la signature supprimée à la demande du signataire (art. 17 RGPD). La signature
          reste établie et son empreinte vérifiable.
        </Text>
      ) : preuve.provider === "docuseal" ? (
        <Text style={s.preuveMention}>
          Signature électronique simple recueillie via DocuSeal (outil auto-hébergé). Le PDF signé
          et le journal d&apos;audit du fournisseur sont conservés par l&apos;organisme.
        </Text>
      ) : preuve.methode === "confirmation_accessible" ? (
        <Text style={s.preuveMention}>
          Signature recueillie par confirmation nominative, sans tracé manuscrit (modalité
          accessible). Elle a la même valeur qu&apos;une signature tracée.
        </Text>
      ) : preuve.mentionPapier !== undefined ? null : (
        <Text style={s.preuveMention}>Image de signature indisponible.</Text>
      )}

      {preuve.mentionPapier === undefined ? (
        <Text style={s.preuveHorodatage}>{`Signé le ${preuve.signeAtLisible}`}</Text>
      ) : null}
      {preuve.mentionPapier !== undefined ? (
        <Text style={s.preuveMention}>{preuve.mentionPapier}</Text>
      ) : preuve.methode === "papier_scanne" ? (
        <Text style={s.preuveMention}>
          Signature manuscrite sur papier, versée au dossier par l&apos;organisme.
        </Text>
      ) : null}
      <Text style={s.preuveEmpreinte}>{`Empreinte : ${preuve.empreinte}`}</Text>
    </View>
  );
}

export interface PartieSignature {
  titre: string;
  nom?: string;
  mention?: string;
  signature?: PreuveSignature | null;
}

/** Zone de 1 à 3 cadres de signature ; sans preuve : cadre vide à remplir au stylo (« Lu et approuvé »). */
export function ZoneSignatures({ parties }: { parties: PartieSignature[] }): React.ReactElement {
  // Signatures apposées : cadres l'un sous l'autre, pour que l'empreinte (64 caractères) tienne entière.
  const empiles = parties.some((p) => p.signature !== undefined);
  return (
    <View wrap={false} style={{ marginTop: 10, marginBottom: E.ecartBlocs }}>
      <View style={empiles ? s.signatureEmpilee : s.signature}>
        {parties.map((p, i) => (
          <React.Fragment key={i}>
            {i > 0 ? <View style={{ width: 10, height: 8 }} /> : null}
            <View style={empiles ? s.signatureCadreEmpile : s.signatureCadre}>
              <Text style={s.titreSignature}>{p.titre}</Text>
              {p.signature ? (
                <PreuveApposee preuve={p.signature} />
              ) : (
                <>
                  <Text style={s.approuve}>Lu et approuvé</Text>
                  {p.nom ? <Text style={s.preuveNom}>{p.nom}</Text> : null}
                  <Text style={s.mentionSignature}>
                    {p.mention ?? "Nom, qualité, signature et cachet"}
                  </Text>
                </>
              )}
            </View>
          </React.Fragment>
        ))}
      </View>
    </View>
  );
}
