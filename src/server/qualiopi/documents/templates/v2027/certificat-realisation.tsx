/**
 * Qualiopi — Certificat de réalisation, charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../certificat-realisation.tsx` (mention `LEGAL_MENTIONS.certificatRealisation` ;
 * bases R.6332-26 et arrêté du 21/12/2018). Types, libellés de nature d'action et engagement de
 * conservation (verbatim du modèle du ministère) sont réexportés de la pièce actuelle.
 *
 * ⚠️ DURÉE EN CENTIÈMES OBLIGATOIRE : `formatHeuresCentiemes(dureeHeures)` (7 → « 7,00 »), jamais
 * « 7h00 » (OPCO Atlas).
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { PageCharte, Carte, LigneChamp, lignesEnPlus, niveauAir } from "./page-2027";
import {
  BlocDuree,
  BlocVerification,
  CartePhrase,
  CarteSignatureCachet,
  DeuxColonnes,
} from "./blocs-formation";
import { SEGMENT_ESSAI } from "@/server/qualiopi/essai/numerotation";
import { LEGAL_MENTIONS, formatHeuresCentiemes } from "@/server/qualiopi/legal/legal-mentions";
import { heuresMinutesFr } from "@/server/qualiopi/evaluations/heures-suivies";
import {
  identificationSignataire,
  signataireOrganisme,
} from "@/server/qualiopi/documents/representant-legal";
import {
  ENGAGEMENT_CONSERVATION_CERTIFICAT,
  NATURE_ACTION_LABELS,
  type CertificatRealisationData,
} from "@/server/qualiopi/documents/templates/certificat-realisation";

export {
  ENGAGEMENT_CONSERVATION_CERTIFICAT,
  NATURE_ACTION_LABELS,
} from "@/server/qualiopi/documents/templates/certificat-realisation";
export type {
  CertificatRealisationData,
  EntrepriseClientData,
  StagiaireData,
} from "@/server/qualiopi/documents/templates/certificat-realisation";

const MODALITE_LABELS: Record<NonNullable<CertificatRealisationData["modalite"]>, string> = {
  presentiel: "Présentiel",
  distanciel: "À distance",
  hybride: "Mixte (présentiel et à distance)",
};

export function CertificatRealisationPdf2027({
  data,
}: {
  data: CertificatRealisationData;
}): React.ReactElement {
  const { identite } = data;
  const signataire = signataireOrganisme(identite, data.dirigeant);
  const prenomNom = `${data.stagiaire.prenom} ${data.stagiaire.nom}`.trim();
  const dispensateur = `représentant légal du dispensateur de l'action concourant au développement des compétences ${signataire.organisme}`;
  const sujet =
    signataire.nom !== null
      ? `Je soussigné(e) ${signataire.nom}, ${dispensateur},`
      : `Le ${dispensateur}`;
  const entrepriseSalarie =
    data.entreprise.raisonSociale.trim() !== "" &&
    data.entreprise.raisonSociale.trim() !== signataire.organisme
      ? `, salarié(e) de l'entreprise ${data.entreprise.raisonSociale.trim()},`
      : "";
  const phraseModele = `${sujet} atteste que ${prenomNom}${entrepriseSalarie} a suivi l'action « ${data.intituleAction} », dont la nature, les dates et la durée réalisée figurent ci-dessous.`;

  // Aération choisie sur la longueur des textes : la pièce garde son nombre de pages (REFONTE-480).
  // Une valeur longue dans les colonnes les empile : la hauteur de deux cartes s'ajoute.
  const empile = [data.entreprise.raisonSociale, data.entreprise.adresse, prenomNom].some(
    (v) => (v ?? "").length > 40,
  );
  const enPlus =
    (empile ? 6 : 0) +
    (data.numero.includes(SEGMENT_ESSAI) ? 10 : 0) +
    lignesEnPlus([
      prenomNom,
      data.entreprise.raisonSociale,
      data.entreprise.adresse,
      data.stagiaire.fonction,
      data.intituleAction,
      identite.raisonSociale,
      identite.adresseSiege,
    ]);
  // Pièce la plus pleine : moyenne (jamais aérée) quand tout tient sur une ligne, sinon serrée. Les
  // lignes de champ restent serrées, l'air est pris autour des cadres.
  const air = niveauAir(enPlus, [-1, 0]);

  const dureeFormatee = formatHeuresCentiemes(data.dureeHeures);

  const verifyUrl =
    data.qrToken && identite.site
      ? `${identite.site}/fr/verifier-attestation/${data.qrToken}`
      : null;

  return (
    <Document>
      <PageCharte
        docTitle="Certificat de réalisation"
        docNumber={data.numero}
        titreCompact
        identite={identite}
        {...(data.estCopie === true ? { estCopie: true } : {})}
      >
        <CartePhrase air={air} phrase={phraseModele} note={LEGAL_MENTIONS.certificatRealisation} />

        {/* Identifiants jamais masqués (pièce d'audit) ; NDA et Qualiopi seulement s'ils existent (F29). */}
        <DeuxColonnes
          si={[data.entreprise.raisonSociale, data.entreprise.adresse, prenomNom]}
          gauche={
            <Carte air={air} cadreEntier dense titre="Organisme de formation">
              <LigneChamp
                air={0}
                etroit
                dense
                label="Raison sociale"
                value={identite.raisonSociale}
                required
              />
              {typeof identite.nda === "string" && identite.nda.trim() !== "" ? (
                <LigneChamp
                  air={0}
                  etroit
                  dense
                  label="N° déclaration activité (NDA)"
                  value={identite.nda.trim()}
                />
              ) : null}
              {identite.qualiopi ? (
                <LigneChamp
                  air={0}
                  etroit
                  dense
                  label="Certification Qualiopi"
                  value={identite.qualiopi}
                />
              ) : null}
              <LigneChamp air={0} etroit dense label="SIRET" value={identite.siret} required />
              <LigneChamp
                air={0}
                etroit
                dense
                label="Adresse"
                value={identite.adresseSiege}
                required
              />
            </Carte>
          }
          droite={
            <>
              <Carte air={air} cadreEntier dense titre="Entreprise / Client">
                <LigneChamp
                  air={0}
                  etroit
                  dense
                  label="Raison sociale"
                  value={data.entreprise.raisonSociale}
                />
                {data.entreprise.siret ? (
                  <LigneChamp air={0} etroit dense label="SIRET" value={data.entreprise.siret} />
                ) : null}
                {data.entreprise.adresse ? (
                  <LigneChamp
                    air={0}
                    etroit
                    dense
                    label="Adresse"
                    value={data.entreprise.adresse}
                  />
                ) : null}
              </Carte>

              <Carte air={air} cadreEntier dense titre="Stagiaire">
                <LigneChamp air={0} etroit dense label="Nom / Prénom" value={prenomNom} />
                {data.stagiaire.fonction ? (
                  <LigneChamp
                    air={0}
                    etroit
                    dense
                    label="Fonction"
                    value={data.stagiaire.fonction}
                  />
                ) : null}
              </Carte>
            </>
          }
        />

        {/* Nature et modalité : modèle annexé à l'arrêté du 21 décembre 2018 (F30). */}
        <Carte air={air} cadreEntier dense titre="Action de formation réalisée">
          <LigneChamp
            air={0}
            dense
            label="Nature de l'action"
            value={NATURE_ACTION_LABELS[data.natureAction ?? "action_formation"]}
          />
          <LigneChamp air={0} dense label="Intitulé de l'action" value={data.intituleAction} />
          {data.modalite ? (
            <LigneChamp
              air={0}
              dense
              label="Modalité d'exécution"
              value={MODALITE_LABELS[data.modalite]}
            />
          ) : null}
          <DeuxColonnes
            gauche={<LigneChamp air={0} dense label="Date de début" value={data.dateDebut} />}
            droite={<LigneChamp air={0} dense label="Date de fin" value={data.dateFin} />}
          />
        </Carte>

        {/* Centièmes (R.6313-3) ET heures-minutes : une seule durée, deux écritures. */}
        <BlocDuree
          libelle="Durée réalisée (format réglementaire en centièmes)"
          valeur={`${dureeFormatee} heures (${heuresMinutesFr(data.dureeHeures)})`}
          note="Conformément à l'arrêté du 21 décembre 2018 — format centièmes obligatoire (OPCO Atlas)."
        />

        {verifyUrl && data.qrToken ? (
          <BlocVerification
            air={air}
            qrDataUrl={data.qrDataUrl}
            qrToken={data.qrToken}
            url={verifyUrl}
            explication="Scannez le QR code ou saisissez l'URL ci-dessus pour vérifier l'authenticité de ce certificat."
          />
        ) : null}

        <CartePhrase air={air} phrase={ENGAGEMENT_CONSERVATION_CERTIFICAT} />

        <CarteSignatureCachet
          air={air}
          lignes={[
            `Fait à ${identite.rcsVille || identite.adresseSiege || "—"}, le ${data.dateEmission}`,
            `Cachet et signature du responsable du dispensateur de formation : ${identificationSignataire(signataire)}`,
          ]}
        />
      </PageCharte>
    </Document>
  );
}
