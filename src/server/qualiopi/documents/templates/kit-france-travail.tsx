/**
 * Qualiopi — Kit France Travail : récapitulatif du dossier AIF/POEI/CSP.
 *
 * Couvre les 3 dispositifs France Travail :
 *   - AIF (Aide Individuelle à la Formation)
 *   - POEI (Préparation Opérationnelle à l'Emploi Individuelle)
 *   - CSP (Contrat de Sécurisation Professionnelle)
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View, Text, StyleSheet } from "@react-pdf/renderer";
import {
  QualiopiPage,
  pdfStyles,
  DocSection,
  FieldRow,
  DataTable,
  LegalCallout,
} from "@/server/qualiopi/documents/charte/v3/dossier";
import { formatEurosFromCents } from "@/server/qualiopi/documents/base-layout";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { CHARTE3_COULEURS } from "@/server/qualiopi/documents/charte/v3/couleurs";

/** Palette v3, avec le vert des coches (`--color-pep-vert`). */
const C = { ...CHARTE3_COULEURS, vert: "#1c5b38" } as const;

// ============================================================
// Styles spécifiques
// ============================================================

const styles = StyleSheet.create({
  pieceRow: {
    flexDirection: "row",
    paddingVertical: 2,
    borderBottomWidth: 1,
    borderBottomColor: C.filet,
    alignItems: "flex-start",
  },
  pieceCheck: {
    width: 9,
    height: 9,
    marginTop: 2,
    marginRight: 7,
    borderWidth: 0.8,
    borderStyle: "solid",
    fontSize: 10.5,
    color: C.vert,
    fontWeight: 800,
  },
  pieceLabelBlock: { flex: 1 },
  pieceLabel: {
    fontSize: 10.5,
    color: C.texte,
  },
  pieceCondition: {
    fontSize: 8,
    color: C.doux,
    fontStyle: "italic",
  },
  racRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  racLabel: {
    fontSize: 10.5,
    fontWeight: 800,
    color: C.texte,
    flex: 1,
  },
  racValue: {
    fontSize: 12,
    fontWeight: 800,
    color: C.brique,
  },
});

// ============================================================
// Types de données
// ============================================================

/**
 * Pied de kit financeur : NDA, et le n° Qualiopi UNIQUEMENT s'il existe.
 *
 * 🔴 F29 — « à renseigner » est une note de chantier destinée à Will. Elle
 * s'imprimait telle quelle sur un document adressé à un financeur, où elle se
 * lit comme un dossier bâclé. Un organisme non encore certifié n'a pas de numéro
 * Qualiopi : on omet la mention au lieu d'annoncer qu'elle manque.
 */
function qualiopiLigne(identite: OrganismeIdentite): string {
  const nda = identite.nda ? `NDA : ${identite.nda}` : "";
  const qualiopi = identite.qualiopi ? `Certification Qualiopi : ${identite.qualiopi}` : "";
  return [nda, qualiopi].filter((p) => p !== "").join(" — ");
}

export type DispositifFranceTravail = "AIF" | "POEI" | "CSP";

export interface BeneficiaireFT {
  nom: string;
  prenom: string;
  identifiantPoleEmploi?: string;
}

export interface EntreprisePoei {
  raisonSociale: string;
  siret?: string;
  offreEmploiReference?: string;
}

export interface MontantsFranceTravail {
  montantAideFranceTravailCents: number;
  resteAChargeCents: number;
  coutTotalCents: number;
}

export interface KitFranceTravailData {
  numero: string;
  dateEmission: string;
  identite: OrganismeIdentite;
  dispositif: DispositifFranceTravail;
  beneficiaire: BeneficiaireFT;
  intituleFormation: string;
  dateDebut: string;
  dateFin: string;
  numeroDossierFranceTravail?: string;
  entreprisePoei?: EntreprisePoei;
  montants: MontantsFranceTravail;
  estCopie?: boolean;
}

// ============================================================
// Helpers
// ============================================================

const DISPOSITIF_LABELS: Record<DispositifFranceTravail, string> = {
  AIF: "AIF — Aide Individuelle à la Formation",
  POEI: "POEI — Préparation Opérationnelle à l'Emploi Individuelle",
  CSP: "CSP — Contrat de Sécurisation Professionnelle",
};

/**
 * Pièces à joindre au dossier France Travail.
 *
 * 🔴 F25 (3e passage) — `mentionTvaRegime` est un PARAMÈTRE, il n'est pas
 * déduit ici. La checklist annonçait l'exonération 261-4-4° en dur alors que le
 * pied de page avait déjà été corrigé : on continuait donc à annoncer à France
 * Travail une exonération non détenue, dans la liste même des pièces à fournir.
 */
function getPiecesRequises(
  dispositif: DispositifFranceTravail,
  mentionTvaRegime: string | null,
): Array<{ label: string; condition: string | null }> {
  const commun: Array<{ label: string; condition: string | null }> = [
    { label: "Accord de financement France Travail", condition: null },
    { label: "Engagement du bénéficiaire / Protocole de formation", condition: null },
    { label: "Attestation de fin de formation (ou certificat de réalisation)", condition: null },
    { label: "Feuilles d'émargement ou relevés de connexion", condition: null },
    { label: "Facture", condition: mentionTvaRegime },
  ];
  if (dispositif === "POEI") {
    commun.unshift({
      label: "Offre d'emploi déposée sur France Travail (POEI)",
      condition: "Référence de l'offre obligatoire",
    });
    commun.push({
      label: "Convention tripartite (Bénéficiaire / Entreprise / France Travail)",
      condition: "Dispositif POEI uniquement",
    });
  }
  if (dispositif === "CSP") {
    commun.unshift({
      label: "Attestation d'entrée en CSP",
      condition: "Dispositif CSP uniquement",
    });
  }
  return commun;
}

// ============================================================
// Composant principal
// ============================================================

export function KitFranceTravailPdf({ data }: { data: KitFranceTravailData }): React.ReactElement {
  const { identite } = data;
  const prenomNom = `${data.beneficiaire.prenom} ${data.beneficiaire.nom}`.trim();
  const pieces = getPiecesRequises(data.dispositif, identite.mentionTvaRegime ?? null);

  return (
    <Document>
      <QualiopiPage
        compact
        docTitle="Kit dossier France Travail"
        docNumber={`N° ${data.numero}`}
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
      >
        {/* Badge dispositif */}
        <LegalCallout variant="info" title="Dispositif">
          {DISPOSITIF_LABELS[data.dispositif]}
        </LegalCallout>

        {/* Identification */}
        <DocSection title="Identification">
          <FieldRow label="Bénéficiaire" value={prenomNom} />
          {data.beneficiaire.identifiantPoleEmploi ? (
            <FieldRow
              label="Identifiant France Travail"
              value={data.beneficiaire.identifiantPoleEmploi}
            />
          ) : null}
          {data.numeroDossierFranceTravail ? (
            <FieldRow label="N° dossier France Travail" value={data.numeroDossierFranceTravail} />
          ) : null}
          <FieldRow label="Formation" value={data.intituleFormation} />
          <FieldRow label="Date de début" value={data.dateDebut} />
          <FieldRow label="Date de fin" value={data.dateFin} />
        </DocSection>

        {/* Entreprise (POEI uniquement) */}
        {data.dispositif === "POEI" && data.entreprisePoei ? (
          <DocSection title="Entreprise partenaire (POEI)">
            <FieldRow label="Raison sociale" value={data.entreprisePoei.raisonSociale} />
            {data.entreprisePoei.siret ? (
              <FieldRow label="SIRET" value={data.entreprisePoei.siret} />
            ) : null}
            {data.entreprisePoei.offreEmploiReference ? (
              <FieldRow
                label="Référence offre d'emploi"
                value={data.entreprisePoei.offreEmploiReference}
              />
            ) : null}
          </DocSection>
        ) : null}

        {/* Pièces constitutives */}
        <DocSection title="Pièces constitutives du dossier">
          {pieces.map((piece, idx) => (
            <View key={idx} style={styles.pieceRow}>
              {/* 🔴 Correctif glyphes 2026-07-26. C'etait un caractere « ☐ »
                (U+2610), absent des 8 polices du projet — verifie a fontkit.
                @react-pdf basculait sur Helvetica/WinAnsi et ecrivait l'octet
                0x10, un caractere de CONTROLE : la colonne « pieces a fournir »
                envoyee au financeur etait donc entierement VIDE, sans que rien
                ne le signale. On dessine la case en geometrie plutot que de
                dependre d'un glyphe : une bordure s'imprime toujours. */}
              <View style={styles.pieceCheck} />
              <View style={styles.pieceLabelBlock}>
                <Text style={styles.pieceLabel}>{piece.label}</Text>
                {piece.condition ? (
                  <Text style={styles.pieceCondition}>{piece.condition}</Text>
                ) : null}
              </View>
            </View>
          ))}
        </DocSection>

        {/* Montants */}
        <DocSection title="Montants de financement">
          <DataTable
            columns={[
              { key: "poste", header: "Poste", flex: 3 },
              { key: "montant", header: "Montant", flex: 1.5, align: "right" },
            ]}
            rows={[
              {
                poste: "Coût total de la formation",
                montant: formatEurosFromCents(data.montants.coutTotalCents),
              },
              {
                poste: "Aide France Travail",
                montant: formatEurosFromCents(data.montants.montantAideFranceTravailCents),
              },
            ]}
          />
          <LegalCallout variant="warning">
            <View style={styles.racRow}>
              <Text style={styles.racLabel}>Reste à charge</Text>
              <Text style={styles.racValue}>
                {formatEurosFromCents(data.montants.resteAChargeCents)}
              </Text>
            </View>
          </LegalCallout>
        </DocSection>

        {/* Mentions légales */}
        <View wrap={false}>
          {/*
            🔴 F25 — la mention TVA vient du régime CONFIGURÉ, jamais d'une
            constante. L'exonération 261-4-4° était imprimée en dur alors que
            `regime_tva` vaut « assujetti » : on annonçait une exonération non
            détenue sur une pièce contractuelle et sur les kits financeurs.
            `null` en régime assujetti → aucun bloc, ce qui est correct.
          */}
          {identite.mentionTvaRegime ? (
            <Text style={[pdfStyles.legalNote, { marginBottom: 0 }]}>
              {identite.mentionTvaRegime}
            </Text>
          ) : null}
          <Text style={[pdfStyles.legalNote, { marginBottom: 0 }]}>{qualiopiLigne(identite)}</Text>
        </View>
      </QualiopiPage>
    </Document>
  );
}
