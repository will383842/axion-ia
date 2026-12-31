/**
 * Charte v3 — page et blocs propres à l'AUTOFACTURE (REFONTE-484). Rien de ce qu'utilisent le devis
 * et la facture n'est modifié : ce fichier ne fait que LIRE `composants.tsx`, `bandeau.tsx`.
 *
 * ── Pourquoi une page à part, et pas `PagePiece` ────────────────────────────
 *
 * Une autofacture est la facture d'un TIERS (formateur, apporteur), établie par nous sous mandat.
 *   - Pas de slogan au pied : « Nous transformons votre entreprise… » y parlerait à la place du
 *     vendeur, et laisserait croire que la pièce est la nôtre.
 *   - Pagination « Page x / y » : le texte d'avant, sans « Axion-IA.com · raison sociale ».
 *
 * Les textes SPÉCIMEN, ESSAI et le pied sont ceux d'avant, mot pour mot.
 * Fonctions PURES (aucun hook). NE PAS "use client".
 */

import React from "react";
import { Image, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { lireLogo } from "../v2/logo";
import { Bandeau, BandeauReduit, type BandeauProps } from "./bandeau";
import { s } from "./composants";
import { CHARTE3_COULEURS as C } from "./couleurs";
import { mm } from "./typo";

const styles = StyleSheet.create({
  ligne: { fontSize: 9, color: C.texte, lineHeight: 1.22, marginBottom: 0.4 },
  ligneLibelle: { fontSize: 9, fontWeight: 700, color: C.doux },
  ligneManque: { fontWeight: 800, color: C.brique },
  piedPage: {
    width: 90,
    textAlign: "right",
    fontSize: 8,
    fontWeight: 800,
    color: C.texte,
    // ⚠️ `lineHeight: 0` est VOULU : un `<Text render>` à interligne non nul disparaît (react-pdf 4).
    lineHeight: 0,
    paddingBottom: 3,
  },
  encartTexte: { fontSize: 9, color: C.texte, lineHeight: 1.22, marginBottom: 0.4 },
  mandant: { flexDirection: "row", alignItems: "center", columnGap: mm(3), marginBottom: 0.8 },
  mandantTexte: { flex: 1 },
});

/** Logo : au moins 25 mm de large (charte), jamais redessiné, sur fond clair. */
const LOGO_MANDANT = mm(25);

/**
 * La mention « … au nom et pour le compte de … », avec notre logo en petit à côté : nous établissons
 * la pièce, nous n'en sommes pas l'émetteur (REFONTE-505).
 */
export function MentionMandataire({ mention }: { mention: string }): React.ReactElement {
  const logo = lireLogo("clair");
  return (
    <View style={styles.mandant} wrap={false}>
      {logo ? (
        // eslint-disable-next-line jsx-a11y/alt-text -- <Image> de @react-pdf/renderer : pas d'attribut alt.
        <Image
          src={logo.src}
          style={{ width: LOGO_MANDANT, height: LOGO_MANDANT / logo.proportion }}
        />
      ) : null}
      <View style={styles.mandantTexte}>
        <Text style={styles.encartTexte}>{mention}</Text>
      </View>
    </View>
  );
}

export const stylesAutofacture = styles;

function manquant(valeur: string): boolean {
  return !valeur || !valeur.trim() || valeur.trim() === "—";
}

/** La valeur, ou « Non renseigné » : un champ obligatoire vide n'est jamais masqué. */
export function ouNonRenseigne(valeur: string): string {
  return manquant(valeur) ? "Non renseigné" : valeur;
}

/** Ligne « libellé : valeur » ; obligatoire et vide : « Non renseigné ». */
export function LigneChamp({
  label,
  value,
  required = false,
}: {
  label: string;
  value: string;
  required?: boolean;
}): React.ReactElement {
  return (
    <Text style={styles.ligne}>
      <Text style={styles.ligneLibelle}>{`${label} : `}</Text>
      {required && manquant(value) ? <Text style={styles.ligneManque}>Non renseigné</Text> : value}
    </Text>
  );
}

function joindre(parts: string[], sep: string): string {
  return parts.filter((p) => p.trim() !== "").join(sep);
}

/** Les trois lignes du pied d'avant (`base-layout`), l'absence de NDA comprise. */
function lignesPied(identite: OrganismeIdentite): string[] {
  return [
    joindre([identite.raisonSociale || "Axion-IA SAS", identite.adresseSiege ?? ""], " — "),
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
    joindre([identite.email ?? "", identite.telephone ?? "", identite.site ?? ""], "  ·  "),
  ].filter((l) => l !== "");
}

export interface PageAutofactureProps {
  bandeau: BandeauProps;
  /** Bandeau réduit des pages suivantes. */
  reference: string;
  docNumber: string;
  identite: OrganismeIdentite;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;
  children: React.ReactNode;
}

export function PageAutofacture({
  bandeau,
  reference,
  docNumber,
  identite,
  estCopie = false,
  estSpecimen = false,
  specimenMotif,
  children,
}: PageAutofactureProps): React.ReactElement {
  // Une pièce d'essai se reconnaît à son numéro (`-ESSAI-`, hors suite légale).
  const estEssai = docNumber.includes(SEGMENT_ESSAI);
  const pied = lignesPied(identite);
  return (
    <Page size="A4" style={s.page}>
      {BandeauReduit({
        libelle: reference,
        ...(bandeau.emetteur ? { emetteur: bandeau.emetteur.nom } : {}),
      })}
      {Bandeau(bandeau)}
      <View style={s.reserveBandeau} />
      {estSpecimen ? (
        <View style={s.avis}>
          <Text style={s.avisTitre}>SPÉCIMEN — sans valeur juridique</Text>
          <Text style={s.avisTexte}>
            {specimenMotif ??
              "Identité de l'organisme incomplète : ce document ne peut pas être remis à un client ou un auditeur."}
          </Text>
        </View>
      ) : null}
      {estEssai ? (
        <View style={s.avis}>
          <Text style={s.avisTitre}>ESSAI — pièce sans valeur</Text>
          <Text style={s.avisTexte}>
            Pièce d&apos;une session d&apos;essai interne : numéro hors suite légale, jamais remise
            à un client ou un auditeur comme pièce réelle.
          </Text>
        </View>
      ) : null}
      {children}
      {/* Même disposition que le pied de la facture : seule la dernière ligne partage sa rangée. */}
      <View style={s.pied} fixed>
        {pied.slice(0, -1).map((l, i) => (
          <Text key={i} style={s.piedLigne}>
            {l}
          </Text>
        ))}
        <View style={s.piedRangee}>
          <View style={s.piedGauche}>
            <Text style={s.piedLigne}>{pied.at(-1) ?? ""}</Text>
          </View>
          <Text
            style={styles.piedPage}
            render={({ pageNumber, totalPages }) => `Page ${pageNumber} / ${totalPages}`}
            fixed
          />
        </View>
      </View>
      {estEssai ? (
        <Text style={s.filigrane} fixed>
          ESSAI
        </Text>
      ) : null}
      {estCopie ? (
        <Text style={s.filigrane} fixed>
          COPIE
        </Text>
      ) : null}
      {estSpecimen ? (
        <Text style={s.filigrane} fixed>
          SPÉCIMEN
        </Text>
      ) : null}
    </Page>
  );
}
