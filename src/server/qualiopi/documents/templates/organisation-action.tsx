/**
 * Qualiopi — Organisation de l'action de formation.
 *
 * Pièce descriptive attendue à l'appui de la déclaration d'activité
 * (art. R.6351-5 C. trav., « organisation des actions ») et preuve du déroulé
 * pour les indicateurs 9 et 12. Le PROGRAMME dit ce qui est enseigné ; cette
 * pièce dit QUAND (calendrier réel `session_jours`), OÙ (lieu résolu comme sur
 * la convention) et COMMENT (rythme, encadrement, suivi de l'exécution).
 *
 * 🔴 Le calendrier vient de `session_jours`, jamais d'un découpage recalculé :
 * ce sont les horaires qui figurent sur les pièces d'émargement, et deux pièces
 * d'un même dossier ne doivent pas se contredire. Les horaires non confirmés
 * sont marqués comme PRÉVISIONNELS — un défaut visible et assumé se défend, le
 * même défaut muet ne se défend pas (même doctrine que D13/D14).
 *
 * Rendu serveur exclusif — NE PAS "use client".
 */

import React from "react";
import { View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { Corps, Note, PieceSession, Rubrique, Tableau } from "../charte/v3/session";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

// ============================================================
// Types
// ============================================================

export interface JourOrganisationData {
  /** Date du jour, déjà formatée (fr-FR). */
  date: string;
  /** Horaires réels `HH:MM` (CHECK SQL côté base). */
  heureDebut: string;
  heureFin: string;
  /** Formateur du jour — vide = formateur principal de la session. */
  formateur: string;
  /** Faux = horaires proposés à la création, jamais confirmés. */
  horairesConfirmes: boolean;
}

export interface OrganisationActionData {
  numero: string;
  estCopie?: boolean;
  estSpecimen?: boolean;
  specimenMotif?: string;

  /** Intitulé de l'action, tel que porté par la convention. */
  intitule: string;
  /** Numéro de la session (traçabilité vers émargements et convention). */
  numeroSession: string;
  /** Date d'édition, déjà formatée. */
  dateEdition: string;

  /** Durée CONTRACTUELLE en heures — celle qui engage. */
  dureeHeures: number;
  modalite: string;
  lieu: string;
  effectifPrevu: number;

  /** Calendrier réel, un élément par journée, trié par date. */
  jours: JourOrganisationData[];
  /** Libellé du rythme, calculé par l'appelant (ex. « 1 journée continue »). */
  rythme: string;

  /** Formateur principal de la session — "" si non assigné. */
  formateurPrincipal: string;
  /** Contact du référent handicap, si désigné. */
  referentHandicapEmail?: string;
}

export interface OrganisationActionProps {
  data: OrganisationActionData;
  identite: OrganismeIdentite;
}

// ============================================================
// Composant
// ============================================================

export function OrganisationActionPdf({
  data,
  identite,
}: OrganisationActionProps): React.ReactElement {
  const auMoinsUnPrevisionnel = data.jours.some((j) => !j.horairesConfirmes);

  return (
    <PieceSession
      docTitle="Organisation de l'action de formation"
      titre={{ debut: "Organisation de l'action de", mot: "formation" }}
      numero={data.numero}
      identite={identite}
      hauteurBandeau={120}
      {...(data.estCopie ? { estCopie: true as const } : {})}
      {...(data.estSpecimen ? { estSpecimen: true as const } : {})}
      {...(data.specimenMotif ? { specimenMotif: data.specimenMotif } : {})}
    >
      {/* 1. Identification */}
      <Rubrique pastille="1." titre="Identification de l'action">
        <V3.Carte style={{ marginBottom: 0 }} insecable={false}>
          <V3.Champ libelle="Intitulé" valeur={data.intitule} obligatoire />
          <V3.Champ libelle="Lieu de déroulement" valeur={data.lieu} obligatoire />
          <V3.Grille colonnes={3}>
            <V3.Champ libelle="Session" valeur={data.numeroSession} />
            <V3.Champ
              libelle="Durée totale"
              valeur={`${data.dureeHeures} heure${data.dureeHeures > 1 ? "s" : ""}`}
              obligatoire
            />
            <V3.Champ libelle="Modalité" valeur={data.modalite} obligatoire />
            <V3.Champ
              libelle="Effectif prévu"
              valeur={`${data.effectifPrevu} stagiaire${data.effectifPrevu > 1 ? "s" : ""}`}
            />
            <V3.Champ libelle="Date d'édition" valeur={data.dateEdition} />
          </V3.Grille>
        </V3.Carte>
      </Rubrique>

      {/* 2. Calendrier — le cœur de la pièce */}
      <Rubrique pastille="2." titre="Calendrier de déroulement" fond={C.framboise}>
        {data.jours.length > 0 ? (
          <>
            <Tableau
              colonnes={[
                { entete: "Date", flex: 2 },
                { entete: "Horaires", flex: 2, centre: true },
                { entete: "Formateur", flex: 3 },
              ]}
              paquet={8}
              lignes={data.jours.map((j) => [
                j.date,
                `${j.heureDebut} – ${j.heureFin}${j.horairesConfirmes ? "" : " *"}`,
                j.formateur || data.formateurPrincipal || "—",
              ])}
            />
            {auMoinsUnPrevisionnel ? (
              <Note>
                * Horaires prévisionnels, non encore confirmés. Les horaires constatés figurent sur
                les feuilles d&apos;émargement.
              </Note>
            ) : null}
          </>
        ) : (
          /*
            On DIT que le calendrier n'est pas arrêté plutôt que d'imprimer une
            section vide : les dates de début et de fin restent portées par la
            convention, et une pièce qui nomme sa lacune est vérifiable.
          */
          <Note>
            Le calendrier détaillé n&apos;est pas encore arrêté pour cette session. Les dates de
            début et de fin figurent sur la convention de formation.
          </Note>
        )}
      </Rubrique>

      {/* 3. Rythme */}
      <Rubrique pastille="3." titre="Durée et rythme" fond={V3.PEP_VERT}>
        <V3.Champ libelle="Rythme" valeur={data.rythme} />
        <Corps>
          L&apos;assiduité est suivie par demi-journée : émargement signé par le stagiaire et le
          formateur en présentiel, relevé de connexion horodaté en distanciel. Ces pièces
          constituent la preuve de l&apos;exécution de l&apos;action.
        </Corps>
      </Rubrique>

      {/* 4. Encadrement */}
      <Rubrique pastille="4." titre="Encadrement et coordination" fond={C.prune}>
        <View>
          <V3.Grille colonnes={2}>
            <V3.Champ
              libelle="Formateur principal"
              valeur={data.formateurPrincipal || "Non renseigné"}
              obligatoire
            />
            <V3.Champ libelle="Coordination pédagogique" valeur={identite.email || "—"} />
            {/* Le nom d'abord : un e-mail générique ne désigne personne (ind. 26 du
                Référentiel national qualité). Cf. le même correctif sur convocation et livret. */}
            <V3.Champ
              libelle="Référent handicap"
              valeur={
                identite.referentHandicapNom || data.referentHandicapEmail || identite.email || "—"
              }
            />
            <V3.Champ
              libelle="Contact référent"
              valeur={data.referentHandicapEmail || identite.email || "—"}
            />
          </V3.Grille>
        </View>
        <Corps>
          Les stagiaires reçoivent une convocation précisant dates, horaires et lieu, ainsi
          qu&apos;un livret d&apos;accueil. Toute difficulté d&apos;organisation peut être signalée
          au contact ci-dessus ; les réclamations sont tracées et suivies.
        </Corps>
      </Rubrique>

      <Note>
        Pièce établie au titre de l&apos;organisation des actions de formation (art. R.6351-5 du
        Code du travail). Le contenu pédagogique de l&apos;action figure au programme, annexé à la
        convention de formation.
      </Note>
    </PieceSession>
  );
}
