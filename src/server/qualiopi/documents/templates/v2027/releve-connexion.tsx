/**
 * Qualiopi — Relevé de connexion (distanciel), charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../releve-connexion.tsx` : remplace la feuille d'émargement pour les formations à
 * distance ; tableau des connexions, durée minimale requise, récapitulatif, source, signatures
 * (formateur et responsable pédagogique) avec les preuves RÉELLEMENT apposées, conservation.
 * Types réexportés de la pièce actuelle.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { Text } from "../../charte/v2/texte";
import { Encadre, Tableau } from "@/server/qualiopi/documents/charte/v2";
import { LigneChamp, PageCharte } from "./page-2027";
import { MentionOuverture, NoteLegale, Section, ZoneSignatures } from "./blocs-formation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import { DOCUMENT_RETENTION_YEARS } from "@/server/qualiopi/legal/legal-mentions";
import type { ReleveConnexionData } from "@/server/qualiopi/documents/templates/releve-connexion";

export type {
  ReleveConnexionData,
  ReleveConnexionParticipant,
} from "@/server/qualiopi/documents/templates/releve-connexion";

export function ReleveConnexionPdf2027({
  data,
  identite,
}: {
  data: ReleveConnexionData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const conformes = data.participants.filter((p) => p.presenceValidee).length;
  const total = data.participants.length;

  return (
    <Document>
      <PageCharte
        docTitle="Relevé de connexion — Distanciel"
        docNumber={data.numero}
        identite={identite}
        {...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {})}
      >
        <MentionOuverture>
          Ce document remplace la feuille d&apos;émargement pour les formations dispensées à
          distance.
        </MentionOuverture>

        <Section title="Informations de la session">
          <LigneChamp label="Formation" value={data.intituleFormation} />
          <LigneChamp label="Date" value={data.date} />
          <LigneChamp label="Horaires" value={`${data.horairesSession} (heure de Paris)`} />
          <LigneChamp label="Plateforme" value={data.plateforme} />
          <LigneChamp label="ID de réunion" value={data.idReunion} />
          <LigneChamp label="Formateur / Formatrice" value={data.nomFormateur} />
          <LigneChamp
            label="Durée minimale requise"
            value={`${data.dureeMinimaleRequisePercent} % de la durée de la session`}
          />
        </Section>

        <Section title="Relevé des connexions">
          <Tableau
            columns={[
              { key: "nom", header: "Nom — Prénom", flex: 3 },
              { key: "connexion", header: "Connexion", flex: 2 },
              { key: "deconnexion", header: "Déconnexion", flex: 2 },
              { key: "duree", header: "Durée effective", flex: 2 },
              { key: "validee", header: "Validée", flex: 1 },
            ]}
            rows={data.participants.map((p) => ({
              nom: p.nomPrenom,
              connexion: p.heureConnexion,
              deconnexion: p.heureDeconnexion,
              duree: p.dureeEffective,
              validee: p.presenceValidee ? "Oui" : "Non",
            }))}
          />
          <Encadre>
            <Text>
              Stagiaires conformes : {conformes} / {total}
            </Text>
          </Encadre>
        </Section>

        <NoteLegale>
          Source : export automatique {data.plateforme} — données horodatées en UTC converties en
          heure de Paris (Europe/Paris).
        </NoteLegale>

        <ZoneSignatures
          parties={[
            {
              titre: "Signature du formateur / de la formatrice",
              signature: data.signatures?.formateur ?? null,
              nom: `Nom : ${data.nomFormateur}`,
              mention: "Date :",
            },
            {
              titre: "Visa du responsable pédagogique",
              signature: data.signatures?.responsable_pedagogique ?? null,
              nom: "Nom :",
              mention: "Date :",
            },
          ]}
        />

        <NoteLegale>Document à conserver {DOCUMENT_RETENTION_YEARS} ans.</NoteLegale>
      </PageCharte>
    </Document>
  );
}
