/**
 * Petits blocs communs aux gabarits de formation, au style de la charte v2 (refonte 2027).
 *
 * Même rôle et mêmes noms que `../charte-documents-formation.tsx` (programme, convocation, attestation,
 * attestation partielle, certificat de réalisation) : un gabarit v2027 change d'import, pas de structure.
 * Pièce COMPOSÉE : aucun `<Document>` propre. Couleurs et tailles LUES dans `charte/v2` (aucun bleu,
 * aucun hexadécimal en dur). Le lien de vérification, bleu en v1, est en brique foncée.
 *
 * Contraintes du moteur : pas de `gap`, pas de bordure d'un seul côté sur un bloc arrondi.
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { Image, StyleSheet, View } from "@react-pdf/renderer";
import { Text } from "../../charte/v2/texte";

import { CHARTE2_COULEURS as C, CHARTE2_ESPACES as E, CHARTE2_TYPO as T } from "../../charte/v2";
import { Carte } from "./page-2027";

const s = StyleSheet.create({
  paragraphe: {
    fontSize: T.corps.taille,
    lineHeight: T.corps.interligne,
    color: C.texte,
    marginBottom: 4,
  },
  gras: { fontWeight: T.graisses.grasse },
  note: {
    fontSize: T.libelle.taille,
    lineHeight: T.corps.interligne,
    color: C.doux,
    fontStyle: "italic",
    marginTop: 4,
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
    fontWeight: T.graisses.grasse,
    color: C.doux,
  },
  resultatValeur: { flex: 1, fontSize: T.courant.taille, color: C.texte },
  qr: { flexDirection: "row", alignItems: "flex-start" },
  qrImage: { width: 90, height: 90, marginRight: 12 },
  qrTexte: { flex: 1 },
  qrToken: {
    fontSize: T.legende.taille,
    fontFamily: "Inconsolata",
    color: C.texte,
    marginBottom: 2,
  },
  qrUrl: { fontSize: T.legende.taille, color: C.briqueProfonde, marginBottom: 2 },
  signature: { flexDirection: "row" },
  signatureSeparateur: { width: 10 },
  signatureCadre: {
    flex: 1,
    minHeight: 84,
    padding: 10,
    borderWidth: 0.85,
    borderStyle: "dashed",
    borderColor: C.bordureForte,
    borderRadius: E.rayonCarte,
    backgroundColor: C.papier,
  },
  duree: {
    backgroundColor: C.peche,
    borderWidth: 1.1,
    borderColor: C.brique,
    borderRadius: E.rayonTotal,
    paddingVertical: 11,
    paddingHorizontal: 13,
    marginBottom: 7,
  },
  dureeLibelle: {
    fontSize: T.libelle.taille,
    fontWeight: T.graisses.grasse,
    color: C.texte,
    marginBottom: 3,
  },
  dureeValeur: { fontSize: T.montantTotal.taille, fontWeight: T.graisses.extra, color: C.texte },
  dureeNote: { fontSize: T.legende.taille, color: C.texte, fontStyle: "italic", marginTop: 3 },
  avertissement: {
    flexDirection: "row",
    backgroundColor: C.peche,
    borderTopRightRadius: E.rayonCarte,
    borderBottomRightRadius: E.rayonCarte,
    marginBottom: 7,
  },
  avertissementLisere: { width: 3, backgroundColor: C.brique },
  avertissementCorps: { flex: 1, paddingVertical: 9, paddingHorizontal: 13 },
  avertissementTitre: {
    fontSize: T.titre3.taille,
    fontWeight: T.graisses.extra,
    color: C.briqueProfonde,
    marginBottom: 3,
  },
});

/** Paragraphe de corps de texte (`gras` : même taille, graisse forte). */
export function Paragraphe({
  gras = false,
  children,
}: {
  gras?: boolean;
  children: React.ReactNode;
}): React.ReactElement {
  return <Text style={gras ? [s.paragraphe, s.gras] : s.paragraphe}>{children}</Text>;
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
}: {
  phrase?: string;
  note?: string;
  grande?: boolean;
}): React.ReactElement {
  return (
    <Carte cadreEntier>
      {phrase ? (
        <Text style={[s.paragraphe, grande ? { fontSize: T.titre3.taille } : {}]}>{phrase}</Text>
      ) : null}
      {note ? <NoteLegale>{note}</NoteLegale> : null}
    </Carte>
  );
}

/** Ligne libellé / valeur des résultats. */
export function LigneResultat({
  libelle,
  valeur,
}: {
  libelle: string;
  valeur: string;
}): React.ReactElement {
  return (
    <View style={s.resultat} wrap={false}>
      <Text style={s.resultatLibelle}>{libelle}</Text>
      <Text style={s.resultatValeur}>{valeur}</Text>
    </View>
  );
}

/** Bloc de vérification d'authenticité : QR (si fourni), jeton, adresse, phrase d'explication. */
export function BlocVerification({
  qrDataUrl,
  qrToken,
  url,
  explication,
}: {
  qrDataUrl?: string | undefined;
  qrToken: string;
  url: string;
  explication: string;
}): React.ReactElement {
  return (
    <Carte cadreEntier titre="Vérification d'authenticité" insecable>
      <View style={s.qr}>
        {qrDataUrl ? (
          // eslint-disable-next-line jsx-a11y/alt-text -- @react-pdf/renderer n'a pas d'attribut alt
          <Image src={qrDataUrl} style={s.qrImage} />
        ) : null}
        <View style={s.qrTexte}>
          <Text style={s.qrToken}>{`Token : ${qrToken}`}</Text>
          <Text style={s.qrUrl}>{url}</Text>
          <NoteLegale>{explication}</NoteLegale>
        </View>
      </View>
    </Carte>
  );
}

/** Carte « Signature et cachet » : un cadre de signature (lieu, date, signataire) et un cadre de cachet. */
export function CarteSignatureCachet({
  lignes,
}: {
  /** Lignes du cadre de gauche, telles qu'imprimées. */
  lignes: string[];
}): React.ReactElement {
  return (
    <Carte cadreEntier titre="Signature et cachet" insecable>
      <View style={s.signature}>
        <View style={s.signatureCadre}>
          {lignes.map((ligne, i) => (
            <Paragraphe key={i}>{ligne}</Paragraphe>
          ))}
        </View>
        <View style={s.signatureSeparateur} />
        <View style={s.signatureCadre}>
          <Paragraphe>Cachet de l&apos;organisme</Paragraphe>
        </View>
      </View>
    </Carte>
  );
}

/** Encadré d'avertissement (ex. « Attestation partielle ») : fond pêche, liseré brique. */
export function EncadreAvertissement({
  titre,
  children,
}: {
  titre: string;
  children: React.ReactNode;
}): React.ReactElement {
  return (
    <View style={s.avertissement} wrap={false}>
      <View style={s.avertissementLisere} />
      <View style={s.avertissementCorps}>
        <Text style={s.avertissementTitre}>{titre}</Text>
        <Text style={s.paragraphe}>{children}</Text>
      </View>
    </View>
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
      <Text style={s.dureeLibelle}>{libelle}</Text>
      <Text style={s.dureeValeur}>{valeur}</Text>
      <Text style={s.dureeNote}>{note}</Text>
    </View>
  );
}
