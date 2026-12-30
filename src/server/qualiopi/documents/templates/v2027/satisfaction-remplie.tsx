/**
 * Qualiopi — Questionnaire de satisfaction RÉPONDU, nominatif et daté de la réponse, charte v2
 * (refonte 2027, lot P4).
 *
 * Même texte que `../satisfaction-remplie.tsx` : ne porte QUE ce qui a été enregistré (note,
 * commentaire, ou saisie de l'organisme titrée comme telle) ; une question sans réponse l'écrit
 * (« Non renseigné »), rien n'est complété ni déduit. Indicateur Qualiopi 30. Types réexportés.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { Encadre } from "@/server/qualiopi/documents/charte/v2";
import { LigneChamp, PageCharte } from "./page-2027";
import { Paragraphe, Reponse, Section } from "./blocs-formation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { SatisfactionRemplieData } from "@/server/qualiopi/documents/templates/satisfaction-remplie";

export type { SatisfactionRemplieData } from "@/server/qualiopi/documents/templates/satisfaction-remplie";

export function SatisfactionRempliePdf2027({
  data,
  identite,
}: {
  data: SatisfactionRemplieData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const moment = data.moment === "chaud" ? "à chaud" : "à froid";
  const docTitle = data.saisieOrganisme
    ? `Satisfaction ${moment} — saisie par l'organisme`
    : `Questionnaire de satisfaction ${moment} — réponses`;
  const origine = data.saisieOrganisme
    ? `Pièce établie à partir des éléments saisis par l'organisme au questionnaire de satisfaction ${moment} — Indicateur Qualiopi 30.`
    : `Pièce établie à partir des réponses enregistrées au questionnaire de satisfaction ${moment} — Indicateur Qualiopi 30.`;

  return (
    <Document>
      <PageCharte docTitle={docTitle} docNumber={data.reference} identite={identite}>
        <LigneChamp label="Stagiaire" value={data.nomStagiaire} />
        <LigneChamp label="Formation" value={data.intituleFormation} />
        <LigneChamp label="Session" value={`du ${data.debutSession} au ${data.finSession}`} />
        <LigneChamp
          label={data.saisieOrganisme ? "Saisie enregistrée le" : "Réponse enregistrée le"}
          value={data.reponduLe}
        />
        <Paragraphe>{`Pièce tirée le ${data.tireeLe}.`}</Paragraphe>
        {data.saisieOrganisme ? (
          <Paragraphe gras>
            Éléments saisis par l&apos;organisme, et non par le ou la stagiaire : ils ne valent pas
            réponse du stagiaire.
          </Paragraphe>
        ) : null}

        <Section title="Appréciation">
          <Reponse
            question="Note globale"
            valeur={data.noteGlobale !== null ? `${data.noteGlobale}/5` : null}
          />
          <Reponse question="Commentaire" valeur={data.commentaire} />
        </Section>

        {data.saisieOrganisme ||
        data.objectifsAtteints !== null ||
        data.pointsForts !== null ||
        data.axesAmelioration !== null ? (
          <Section title="Détail">
            <Reponse question="Objectifs atteints" valeur={data.objectifsAtteints} />
            <Reponse question="Points forts" valeur={data.pointsForts} />
            <Reponse question="Axes d'amélioration" valeur={data.axesAmelioration} />
          </Section>
        ) : null}

        <Encadre>
          {origine} Droit d&apos;accès :{" "}
          {identite.dpoEmail || identite.email || "contact@formation"}.
        </Encadre>
      </PageCharte>
    </Document>
  );
}
