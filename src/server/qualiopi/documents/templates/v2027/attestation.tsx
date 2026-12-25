/**
 * Qualiopi — Attestation de fin de formation (complète), charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../attestation.tsx` (mention légale EXACTE `LEGAL_MENTIONS.attestation`, dernier
 * alinéa de L.6313-7 du Code du travail) : seule la charte change (`charte/v2`, aucun bleu).
 * Les types de données sont ceux de la pièce actuelle, réexportés : mêmes données, deux rendus.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens. La bascule (PB) archive l'ancienne
 * version, met celle-ci à sa place et incrémente `GABARIT_VERSIONS`.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { PageCharte, Carte, LigneChamp } from "@/server/qualiopi/documents/charte/v2";
import {
  BlocVerification,
  CartePhrase,
  CarteSignatureCachet,
  LigneResultat,
} from "./blocs-formation";
import { LEGAL_MENTIONS } from "@/server/qualiopi/legal/legal-mentions";
import { NATURE_ACTION_LABELS } from "@/server/qualiopi/documents/templates/certificat-realisation";
import { assiduiteSurMinutes, heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import { libelleModalite } from "@/server/qualiopi/documents/libelles-enumerations";
import {
  identificationSignataire,
  signataireOrganisme,
  sujetAttestation,
} from "@/server/qualiopi/documents/representant-legal";
import type { AttestationData } from "@/server/qualiopi/documents/templates/attestation";

export type {
  AttestationData,
  BeneficiaireData,
  FormationData,
  ResultatsFormationData,
} from "@/server/qualiopi/documents/templates/attestation";

const hMin = heuresMinutesFr;

export function AttestationPdf2027({ data }: { data: AttestationData }): React.ReactElement {
  const { identite } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.beneficiaire.prenom} ${data.beneficiaire.nom}`.trim();

  const verifyUrl =
    data.qrToken && identite.site
      ? `${identite.site}/fr/verifier-attestation/${data.qrToken}`
      : null;

  return (
    <Document>
      <PageCharte
        docTitle="Attestation de fin de formation"
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
      >
        {/* La phrase certifie ce que la pièce prouve (le suivi) et renvoie aux résultats, imprimés
            tels quels : jamais « en a satisfait les exigences » (audit 2026-09-14, X-documents-pdf-07). */}
        <CartePhrase
          grande
          phrase={`${sujetAttestation(signataire)} atteste que ${prenomNom} a suivi la formation mentionnée ci-dessous. Les résultats de l'évaluation des acquis figurent ci-après.`}
          note={LEGAL_MENTIONS.attestation}
        />

        <Carte titre="Bénéficiaire">
          <LigneChamp label="Nom / Prénom" value={prenomNom} />
          {data.beneficiaire.entreprise ? (
            <LigneChamp label="Entreprise" value={data.beneficiaire.entreprise} />
          ) : null}
          {data.beneficiaire.fonction ? (
            <LigneChamp label="Fonction" value={data.beneficiaire.fonction} />
          ) : null}
        </Carte>

        <Carte titre="Formation suivie">
          <LigneChamp label="Intitulé" value={data.formation.intitule} />
          <LigneChamp
            label="Nature de l'action"
            value={NATURE_ACTION_LABELS[data.formation.natureAction ?? "action_formation"]}
          />
          <LigneChamp label="Objectifs" value={data.formation.objectifs} />
          <LigneChamp label="Durée totale" value={`${hMin(data.formation.dureeHeures)}`} />
          <LigneChamp label="Du" value={data.formation.dateDebut} />
          <LigneChamp label="Au" value={data.formation.dateFin} />
          <LigneChamp label="Modalité" value={libelleModalite(data.formation.modalite)} />
          <LigneChamp label="Formateur(rice)" value={data.formation.formateur} />
        </Carte>

        {/* Assiduité calculée sur les MINUTES (2e relecture A09), jamais sur des heures arrondies. */}
        <Carte titre="Résultats">
          <LigneResultat
            libelle="Assiduité"
            valeur={`${hMin(data.resultats.heuresSuivies)} / ${hMin(data.resultats.heuresTotales)} = ${assiduiteSurMinutes(data.resultats.heuresSuivies, data.resultats.heuresTotales)}`}
          />
          {data.resultats.evaluationObtenue ? (
            <LigneResultat libelle="Évaluation" valeur={data.resultats.evaluationObtenue} />
          ) : null}
          <LigneResultat
            libelle="Compétences acquises"
            valeur={data.resultats.competencesAcquises}
          />
          {data.resultats.competencesReserves ? (
            <LigneResultat libelle="Réserves" valeur={data.resultats.competencesReserves} />
          ) : null}
        </Carte>

        {verifyUrl && data.qrToken ? (
          <BlocVerification
            qrDataUrl={data.qrDataUrl}
            qrToken={data.qrToken}
            url={verifyUrl}
            explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de cette attestation."
          />
        ) : null}

        <CarteSignatureCachet
          lignes={[
            `Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`,
            `Le représentant légal : ${identificationSignataire(signataire)}`,
          ]}
        />
      </PageCharte>
    </Document>
  );
}
