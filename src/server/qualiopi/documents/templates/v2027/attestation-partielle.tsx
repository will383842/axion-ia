/**
 * Qualiopi — Attestation partielle de formation, charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../attestation-partielle.tsx` (mention `LEGAL_MENTIONS.attestation`, dernier alinéa
 * de L.6313-7) : la partialité ne porte que sur la PRÉSENCE, les résultats de l'évaluation sont
 * imprimés tels quels, et à 0 minute suivie la pièce ne dit jamais « a (partiellement) suivi ».
 * Types réexportés de la pièce actuelle.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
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
  EncadreAvertissement,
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
import type { AttestationPartielleData } from "@/server/qualiopi/documents/templates/attestation-partielle";

export type {
  AttestationPartielleData,
  BeneficiaireDataP,
  FormationDataP,
  ResultatsPartielsData,
} from "@/server/qualiopi/documents/templates/attestation-partielle";

const hMin = heuresMinutesFr;
const assiduitePercent = assiduiteSurMinutes;

export function AttestationPartiellePdf2027({
  data,
}: {
  data: AttestationPartielleData;
}): React.ReactElement {
  const { identite } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.beneficiaire.prenom} ${data.beneficiaire.nom}`.trim();
  const aucuneHeure = Math.round(data.resultats.heuresSuivies * 60) === 0;

  // Aération choisie sur la longueur des textes : la pièce garde son nombre de pages (REFONTE-480).
  const enPlus =
    // Une valeur longue dans les colonnes les empile : une ligne ou deux de plus.
    2 *
      [data.beneficiaire.entreprise, data.beneficiaire.fonction, data.formation.formateur].filter(
        (v) => (v ?? "").length > 40,
      ).length +
    // Bandeau « ESSAI » : la pièce d'essai reste au réglage serré.
    (data.numero.includes(SEGMENT_ESSAI) ? 10 : 0) +
    // Titre sur deux lignes et phrase plus longue.
    (aucuneHeure ? 2 : 0) +
    lignesEnPlus([
      prenomNom,
      data.beneficiaire.entreprise,
      data.beneficiaire.fonction,
      data.formation.intitule,
      data.formation.objectifs,
      data.formation.formateur,
      data.resultats.evaluationObtenue,
      data.resultats.competencesPartiellesValidees,
      data.resultats.competencesReserves,
      identite.raisonSociale,
      identite.adresseSiege,
    ]);
  const air = niveauAir(enPlus, [-1, 1]);

  const verifyUrl =
    data.qrToken && identite.site
      ? `${identite.site}/fr/verifier-attestation/${data.qrToken}`
      : null;

  return (
    <Document>
      <PageCharte
        docTitle={
          aucuneHeure
            ? "Attestation de fin de formation — aucune heure suivie"
            : "Attestation partielle de formation"
        }
        docNumber={data.numero}
        titreCompact
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
      >
        <EncadreAvertissement titre={aucuneHeure ? "Aucune heure suivie" : "Attestation partielle"}>
          {aucuneHeure
            ? `Aucune heure de formation suivie sur ${hMin(data.resultats.heuresTotales)} prévues (assiduité ${assiduitePercent(data.resultats.heuresSuivies, data.resultats.heuresTotales)}). Les résultats de l'évaluation des acquis figurent ci-après.`
            : `Formation suivie en partie : ${hMin(data.resultats.heuresSuivies)} sur ${hMin(data.resultats.heuresTotales)} prévues (assiduité ${assiduitePercent(data.resultats.heuresSuivies, data.resultats.heuresTotales)}). Les résultats de l'évaluation des acquis figurent ci-après.`}
        </EncadreAvertissement>

        <CartePhrase
          air={air}
          grande
          phrase={
            aucuneHeure
              ? `${sujetAttestation(signataire)} atteste que ${prenomNom}, inscrit(e) à la formation mentionnée ci-dessous, n'a suivi aucune heure de la formation.`
              : `${sujetAttestation(signataire)} atteste que ${prenomNom} a partiellement suivi la formation mentionnée ci-dessous.`
          }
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

        <Carte air={air} cadreEntier dense titre="Formation concernée">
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
            label="Durée totale prévue"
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

        {/* À 0 h, rien n'est « partiel » (3e relecture A09). */}
        <Carte air={air} cadreEntier dense titre={aucuneHeure ? "Résultats" : "Résultats partiels"}>
          <LigneResultat
            air={air}
            libelle="Durée réelle suivie"
            valeur={`${hMin(data.resultats.heuresSuivies)}`}
          />
          <LigneResultat
            air={air}
            libelle="Assiduité"
            valeur={`${hMin(data.resultats.heuresSuivies)} / ${hMin(data.resultats.heuresTotales)} = ${assiduitePercent(data.resultats.heuresSuivies, data.resultats.heuresTotales)}`}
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
            valeur={data.resultats.competencesPartiellesValidees}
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
