/**
 * Qualiopi — Attestation de fin de formation (complète, ≥ 80 % assiduité).
 *
 * Mention légale EXACTE : LEGAL_MENTIONS.attestation
 * Base : dernier alinéa de L.6313-7 du Code du travail (cf. `LEGAL_MENTIONS.attestation`).
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { Diplome } from "./diplome-attestation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { NATURE_ACTION_LABELS } from "./certificat-realisation";
import { assiduiteSurMinutes, heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import { libelleModalite } from "@/server/qualiopi/documents/libelles-enumerations";
import {
  identificationSignataire,
  signataireOrganisme,
  sujetAttestation,
} from "@/server/qualiopi/documents/representant-legal";

// ============================================================
// Types de données
// ============================================================

export interface BeneficiaireData {
  nom: string;
  prenom: string;
  entreprise?: string;
  fonction?: string;
}

export interface FormationData {
  intitule: string;
  objectifs: string;
  dureeHeures: number;
  dateDebut: string;
  dateFin: string;
  modalite: string;
  formateur: string;
  /**
   * Nature de l'action (mention de l'attestation). Même clé, même libellé et même défaut
   * (« Action de formation ») que le certificat de réalisation du dossier.
   */
  natureAction?: keyof typeof NATURE_ACTION_LABELS;
}

export interface ResultatsFormationData {
  heuresSuivies: number;
  heuresTotales: number;
  evaluationObtenue?: string;
  competencesAcquises: string;
  /** Les mêmes compétences une à une, pour la liste à coches (sinon la phrase est imprimée). */
  competencesListe?: string[];
  /**
   * Réserves : partiellement acquis, non acquis, non évalués (F21).
   *
   * Absent quand tout est acquis — une rubrique « Non acquis : — » attire l'œil
   * sur un vide sans rien signifier. L6353-1 impose de restituer les RÉSULTATS
   * de l'évaluation ; les taire rendrait l'attestation inexacte.
   */
  competencesReserves?: string;
}

export interface AttestationData {
  numero: string;
  dateEmission: string;
  identite: OrganismeIdentite;
  /**
   * Nom du représentant légal signataire. Prime sur `identite.representantLegalNom`.
   * Absent des deux → « Le représentant légal de <raison sociale> », jamais la
   * raison sociale présentée comme une personne (`representant-legal.ts`).
   */
  dirigeant?: string;
  beneficiaire: BeneficiaireData;
  formation: FormationData;
  resultats: ResultatsFormationData;
  qrToken?: string;
  qrDataUrl?: string;
  estCopie?: boolean;
  /** Posés par `documents-service` (identité d'organisme incomplète). */
  estSpecimen?: boolean;
  specimenMotif?: string;
}

// ============================================================
// Helpers
// ============================================================

/** Assiduité calculée sur les MINUTES (2e relecture A09), pas sur des heures arrondies. */
function assiduitePercent(data: ResultatsFormationData): string {
  return assiduiteSurMinutes(data.heuresSuivies, data.heuresTotales);
}

/** Heures en heures ET minutes (« 6 h 30 ») — « les heures effectivement suivies ». */
const hMin = heuresMinutesFr;

// ============================================================
// Composant principal
// ============================================================

export function AttestationPdf({ data }: { data: AttestationData }): React.ReactElement {
  const { identite, formation, resultats } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.beneficiaire.prenom} ${data.beneficiaire.nom}`.trim();

  const verifyUrl =
    data.qrToken && identite.site
      ? `${identite.site}/fr/verifier-attestation/${data.qrToken}`
      : null;

  return (
    <Document>
      <Diplome
        mentionLegale={LEGAL_MENTIONS.attestation}
        numero={data.numero}
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
        {...(data.estSpecimen === true ? { estSpecimen: true } : {})}
        {...(data.specimenMotif !== undefined ? { specimenMotif: data.specimenMotif } : {})}
        docTitle="Attestation de fin de formation"
        // 🔴 Audit initial 2026-09-14 (X-documents-pdf-07) : la phrase certifie ce que la pièce
        // prouve, le suivi, et renvoie aux résultats, imprimés tels quels.
        avant={`${sujetAttestation(signataire)} atteste que`}
        nom={prenomNom}
        apres="a suivi la formation mentionnée ci-dessous."
        intitule={formation.intitule}
        suite="Les résultats de l'évaluation des acquis figurent ci-après."
        cachet={{ gros: hMin(formation.dureeHeures), petit: "de formation" }}
        {...(verifyUrl && data.qrToken
          ? { verification: { qrDataUrl: data.qrDataUrl, qrToken: data.qrToken, url: verifyUrl } }
          : {})}
        faitA={`Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`}
        signataire={`Le représentant légal : ${identificationSignataire(signataire)}`}
        titreFormation="La formation suivie"
        champs={[
          { libelle: "Intitulé", valeur: formation.intitule },
          // 🔴 X-documents-pdf-05 : l'attestation porte la nature de l'action.
          {
            libelle: "Nature de l'action",
            valeur: NATURE_ACTION_LABELS[formation.natureAction ?? "action_formation"],
            demi: true,
          },
          { libelle: "Durée totale", valeur: hMin(formation.dureeHeures), demi: true },
          { libelle: "Objectifs", valeur: formation.objectifs },
          { libelle: "Du", valeur: formation.dateDebut, demi: true },
          { libelle: "Au", valeur: formation.dateFin, demi: true },
          { libelle: "Modalité", valeur: libelleModalite(formation.modalite), demi: true },
          { libelle: "Formateur(rice)", valeur: formation.formateur, demi: true },
        ]}
        beneficiaire={[
          { libelle: "Nom / Prénom", valeur: prenomNom },
          ...(data.beneficiaire.entreprise
            ? [{ libelle: "Entreprise", valeur: data.beneficiaire.entreprise }]
            : []),
          ...(data.beneficiaire.fonction
            ? [{ libelle: "Fonction", valeur: data.beneficiaire.fonction }]
            : []),
        ]}
        titreResultats="Résultats"
        assiduite={{
          pourcentage: assiduitePercent(resultats),
          ligne: `${hMin(resultats.heuresSuivies)} / ${hMin(resultats.heuresTotales)} = ${assiduitePercent(resultats)}`,
        }}
        {...(resultats.evaluationObtenue ? { evaluation: resultats.evaluationObtenue } : {})}
        competences={resultats.competencesAcquises}
        {...(resultats.competencesListe ? { competencesListe: resultats.competencesListe } : {})}
        {...(resultats.competencesReserves ? { reserves: resultats.competencesReserves } : {})}
      />
    </Document>
  );
}
