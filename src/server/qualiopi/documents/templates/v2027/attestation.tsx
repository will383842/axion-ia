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
import { PageCharte, Carte, LigneChamp } from "./page-2027";
import {
  BlocVerification,
  CartePhrase,
  DeuxColonnes,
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

        <Carte cadreEntier dense titre="Bénéficiaire">
          <LigneChamp dense label="Nom / Prénom" value={prenomNom} />
          <DeuxColonnes
            si={[data.beneficiaire.entreprise, data.beneficiaire.fonction]}
            gauche={
              data.beneficiaire.entreprise ? (
                <LigneChamp dense label="Entreprise" value={data.beneficiaire.entreprise} />
              ) : null
            }
            droite={
              data.beneficiaire.fonction ? (
                <LigneChamp dense label="Fonction" value={data.beneficiaire.fonction} />
              ) : null
            }
          />
        </Carte>

        <Carte cadreEntier dense titre="Formation suivie">
          <LigneChamp dense label="Intitulé" value={data.formation.intitule} />
          <LigneChamp
            dense
            label="Nature de l'action"
            value={NATURE_ACTION_LABELS[data.formation.natureAction ?? "action_formation"]}
          />
          <LigneChamp dense label="Objectifs" value={data.formation.objectifs} />

          <LigneChamp dense label="Durée totale" value={`${hMin(data.formation.dureeHeures)}`} />
          <DeuxColonnes
            gauche={<LigneChamp dense label="Du" value={data.formation.dateDebut} />}
            droite={<LigneChamp dense label="Au" value={data.formation.dateFin} />}
          />
          <DeuxColonnes
            si={[data.formation.formateur]}
            gauche={
              <LigneChamp dense label="Modalité" value={libelleModalite(data.formation.modalite)} />
            }
            droite={<LigneChamp dense label="Formateur(rice)" value={data.formation.formateur} />}
          />
        </Carte>

        {/* Assiduité calculée sur les MINUTES (2e relecture A09), jamais sur des heures arrondies. */}
        <Carte cadreEntier dense titre="Résultats">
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
