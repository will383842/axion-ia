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
import { PageCharte, Carte, LigneChamp, lignesEnPlus, niveauAir } from "./page-2027";
import {
  BlocVerification,
  CartePhrase,
  DeuxColonnes,
  CarteSignatureCachet,
  LigneResultat,
} from "./blocs-formation";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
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

  // Aération choisie sur la longueur des textes : la pièce garde son nombre de pages (REFONTE-480).
  const enPlus =
    // Une valeur longue dans les colonnes les empile : une ligne ou deux de plus.
    2 *
      [data.beneficiaire.entreprise, data.beneficiaire.fonction, data.formation.formateur].filter(
        (v) => (v ?? "").length > 40,
      ).length +
    // Bandeau « ESSAI » : la pièce d'essai reste au réglage serré.
    (data.numero.includes(SEGMENT_ESSAI) ? 10 : 0) +
    lignesEnPlus([
      prenomNom,
      data.beneficiaire.entreprise,
      data.beneficiaire.fonction,
      data.formation.intitule,
      data.formation.objectifs,
      data.formation.formateur,
      data.resultats.evaluationObtenue,
      data.resultats.competencesAcquises,
      data.resultats.competencesReserves,
      identite.raisonSociale,
      identite.adresseSiege,
    ]);
  const air = niveauAir(enPlus, [0, 6]);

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
          air={air}
          grande
          phrase={`${sujetAttestation(signataire)} atteste que ${prenomNom} a suivi la formation mentionnée ci-dessous. Les résultats de l'évaluation des acquis figurent ci-après.`}
          note={LEGAL_MENTIONS.attestation}
        />

        <Carte air={air} cadreEntier dense titre="Bénéficiaire">
          <LigneChamp air={air} dense label="Nom / Prénom" value={prenomNom} />
          <DeuxColonnes
            si={[data.beneficiaire.entreprise, data.beneficiaire.fonction]}
            gauche={
              data.beneficiaire.entreprise ? (
                <LigneChamp
                  air={air}
                  dense
                  label="Entreprise"
                  value={data.beneficiaire.entreprise}
                />
              ) : null
            }
            droite={
              data.beneficiaire.fonction ? (
                <LigneChamp air={air} dense label="Fonction" value={data.beneficiaire.fonction} />
              ) : null
            }
          />
        </Carte>

        <Carte air={air} cadreEntier dense titre="Formation suivie">
          <LigneChamp air={air} dense label="Intitulé" value={data.formation.intitule} />
          <LigneChamp
            air={air}
            dense
            label="Nature de l'action"
            value={NATURE_ACTION_LABELS[data.formation.natureAction ?? "action_formation"]}
          />
          <LigneChamp air={air} dense label="Objectifs" value={data.formation.objectifs} />

          <LigneChamp
            air={air}
            dense
            label="Durée totale"
            value={`${hMin(data.formation.dureeHeures)}`}
          />
          <DeuxColonnes
            gauche={<LigneChamp air={air} dense label="Du" value={data.formation.dateDebut} />}
            droite={<LigneChamp air={air} dense label="Au" value={data.formation.dateFin} />}
          />
          <DeuxColonnes
            si={[data.formation.formateur]}
            gauche={
              <LigneChamp
                air={air}
                dense
                label="Modalité"
                value={libelleModalite(data.formation.modalite)}
              />
            }
            droite={
              <LigneChamp
                air={air}
                dense
                label="Formateur(rice)"
                value={data.formation.formateur}
              />
            }
          />
        </Carte>

        {/* Assiduité calculée sur les MINUTES (2e relecture A09), jamais sur des heures arrondies. */}
        <Carte air={air} cadreEntier dense titre="Résultats">
          <LigneResultat
            air={air}
            libelle="Assiduité"
            valeur={`${hMin(data.resultats.heuresSuivies)} / ${hMin(data.resultats.heuresTotales)} = ${assiduiteSurMinutes(data.resultats.heuresSuivies, data.resultats.heuresTotales)}`}
          />
          {data.resultats.evaluationObtenue ? (
            <LigneResultat
              air={air}
              libelle="Évaluation"
              valeur={data.resultats.evaluationObtenue}
            />
          ) : null}
          <LigneResultat
            air={air}
            libelle="Compétences acquises"
            valeur={data.resultats.competencesAcquises}
          />
          {data.resultats.competencesReserves ? (
            <LigneResultat
              air={air}
              libelle="Réserves"
              valeur={data.resultats.competencesReserves}
            />
          ) : null}
        </Carte>

        {verifyUrl && data.qrToken ? (
          <BlocVerification
            air={air}
            qrDataUrl={data.qrDataUrl}
            qrToken={data.qrToken}
            url={verifyUrl}
            explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de cette attestation."
          />
        ) : null}

        <CarteSignatureCachet
          air={air}
          lignes={[
            `Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`,
            `Le représentant légal : ${identificationSignataire(signataire)}`,
          ]}
        />
      </PageCharte>
    </Document>
  );
}
