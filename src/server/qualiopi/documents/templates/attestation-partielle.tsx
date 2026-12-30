/**
 * Qualiopi — Attestation partielle de formation (assiduité sous le seuil de
 * présence complète, y compris sous 60 % : la pièce est remise, L.6313-7 dern. al.).
 *
 * Identique à l'attestation complète MAIS :
 *  - Titre : "Attestation partielle de formation"
 *  - Durée réelle suivie affichée explicitement
 *  - La partialité porte sur la PRÉSENCE ; les résultats de l'évaluation sont
 *    imprimés tels quels, jamais présentés comme « partiellement validés »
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

export interface BeneficiaireDataP {
  nom: string;
  prenom: string;
  entreprise?: string;
  fonction?: string;
}

export interface FormationDataP {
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

export interface ResultatsPartielsData {
  heuresSuivies: number;
  heuresTotales: number;
  evaluationObtenue?: string;
  competencesPartiellesValidees: string;
  /** Les mêmes compétences une à une, pour la liste à coches (sinon la phrase est imprimée). */
  competencesListe?: string[];
  /** Réserves : partiellement acquis, non acquis, non évalués (F21). */
  competencesReserves?: string;
}

export interface AttestationPartielleData {
  numero: string;
  dateEmission: string;
  identite: OrganismeIdentite;
  /**
   * Nom du représentant légal signataire. Prime sur `identite.representantLegalNom`.
   * Absent des deux → « Le représentant légal de <raison sociale> » (`representant-legal.ts`).
   */
  dirigeant?: string;
  beneficiaire: BeneficiaireDataP;
  formation: FormationDataP;
  resultats: ResultatsPartielsData;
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

/**
 * Heures en heures ET minutes (« 6 h 30 »), assiduité calculée sur les minutes.
 * 🔴 2e relecture A09 : l'arrondi à l'heure et l'assiduité recalculée depuis cet
 * arrondi contredisaient « les heures effectivement suivies » du règlement publié.
 */
const hMin = heuresMinutesFr;
const assiduitePercent = assiduiteSurMinutes;

// ============================================================
// Composant principal
// ============================================================

export function AttestationPartiellePdf({
  data,
}: {
  data: AttestationPartielleData;
}): React.ReactElement {
  const { identite, formation, resultats } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.beneficiaire.prenom} ${data.beneficiaire.nom}`.trim();
  const aucuneHeure = Math.round(resultats.heuresSuivies * 60) === 0;
  const assiduite = assiduitePercent(resultats.heuresSuivies, resultats.heuresTotales);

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
        docTitle={
          aucuneHeure
            ? "Attestation de fin de formation — aucune heure suivie"
            : "Attestation partielle de formation"
        }
        // 🔴 M-documents-pdf-11 / X-documents-pdf-07 : la partialité ne dit que la PRÉSENCE.
        // 🔴 2e relecture A09 : à 0 minute suivie, la pièce ne dit JAMAIS « a (partiellement)
        // suivi ». Elle atteste l'inscription et l'absence de suivi.
        avertissement={{
          titre: aucuneHeure ? "Aucune heure suivie" : "Attestation partielle",
          texte: aucuneHeure
            ? `Aucune heure de formation suivie sur ${hMin(resultats.heuresTotales)} prévues (assiduité ${assiduite}). Les résultats de l'évaluation des acquis figurent ci-après.`
            : `Formation suivie en partie : ${hMin(resultats.heuresSuivies)} sur ${hMin(resultats.heuresTotales)} prévues (assiduité ${assiduite}). Les résultats de l'évaluation des acquis figurent ci-après.`,
        }}
        avant={`${sujetAttestation(signataire)} atteste que`}
        // La virgule de la phrase reste après le nom quand elle précède « inscrit(e) ».
        nom={aucuneHeure ? `${prenomNom},` : prenomNom}
        apres={
          aucuneHeure
            ? "inscrit(e) à la formation mentionnée ci-dessous, n'a suivi aucune heure de la formation."
            : "a partiellement suivi la formation mentionnée ci-dessous."
        }
        intitule={formation.intitule}
        {...(aucuneHeure
          ? {}
          : { cachet: { gros: hMin(resultats.heuresSuivies), petit: "suivies" } })}
        {...(verifyUrl && data.qrToken
          ? { verification: { qrDataUrl: data.qrDataUrl, qrToken: data.qrToken, url: verifyUrl } }
          : {})}
        faitA={`Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`}
        signataire={`Le représentant légal : ${identificationSignataire(signataire)}`}
        titreFormation="La formation concernée"
        champs={[
          { libelle: "Intitulé", valeur: formation.intitule },
          {
            libelle: "Nature de l'action",
            valeur: NATURE_ACTION_LABELS[formation.natureAction ?? "action_formation"],
            demi: true,
          },
          { libelle: "Durée totale prévue", valeur: hMin(formation.dureeHeures), demi: true },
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
        // 🔴 3e relecture A09 : à 0 h, rien n'est « partiel ».
        titreResultats={aucuneHeure ? "Résultats" : "Résultats partiels"}
        dureeSuivie={hMin(resultats.heuresSuivies)}
        assiduite={{
          pourcentage: assiduite,
          ligne: `${hMin(resultats.heuresSuivies)} / ${hMin(resultats.heuresTotales)} = ${assiduite}`,
        }}
        {...(resultats.evaluationObtenue ? { evaluation: resultats.evaluationObtenue } : {})}
        competences={resultats.competencesPartiellesValidees}
        {...(resultats.competencesListe ? { competencesListe: resultats.competencesListe } : {})}
        {...(resultats.competencesReserves ? { reserves: resultats.competencesReserves } : {})}
      />
    </Document>
  );
}
