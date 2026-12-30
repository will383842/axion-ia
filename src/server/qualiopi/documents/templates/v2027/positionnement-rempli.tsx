/**
 * Qualiopi — Positionnement REMPLI, nominatif et daté, charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../positionnement-rempli.tsx` : ne porte QUE ce qui a été enregistré, avec l'instant
 * de la réponse et le début de la session ; une question sans réponse l'écrit (« Non renseigné »).
 *
 * 🔴 Minimisation conservée à l'identique : la précision d'un besoin d'adaptation (donnée de santé)
 * n'y figure JAMAIS ; la ligne « Précision » n'apparaît que si la RÉPONSE déclare « Oui » ET atteste
 * qu'une précision a été saisie ; rien de la fiche stagiaire n'y figure. Types réexportés.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { Encadre } from "@/server/qualiopi/documents/charte/v2";
import { LigneChamp, PageCharte } from "./page-2027";
import { LigneNiveau, Paragraphe, Reponse, Section, TexteReponse } from "./blocs-formation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  libelleBesoinAdaptation,
  PRECISION_DANS_LA_REPONSE,
} from "@/server/qualiopi/positionnement/lecture-positionnement";
import type { PositionnementRempliData } from "@/server/qualiopi/documents/templates/positionnement-rempli";

export type { PositionnementRempliData } from "@/server/qualiopi/documents/templates/positionnement-rempli";

const NON_RENSEIGNE = "Non renseigné";

export function PositionnementRempliPdf2027({
  data,
  identite,
}: {
  data: PositionnementRempliData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const p = data.positionnement;
  const docTitle = p.saisieAdmin
    ? "Positionnement — saisie par l'organisme"
    : "Positionnement à l'entrée — réponses";
  const couvreIndicateur10 =
    !p.saisieAdmin && p.besoinAdaptation !== null && data.reponduAvantDebut;
  const origine = p.saisieAdmin
    ? "Pièce établie à partir des éléments saisis par l'organisme au questionnaire de positionnement — Indicateurs Qualiopi 4 et 8."
    : `Pièce établie à partir des réponses enregistrées au questionnaire de positionnement — Indicateurs Qualiopi ${couvreIndicateur10 ? "4, 8 et 10" : "4 et 8"}.`;

  return (
    <Document>
      <PageCharte docTitle={docTitle} docNumber={data.reference} identite={identite}>
        <LigneChamp label="Stagiaire" value={data.nomStagiaire} />
        <LigneChamp label="Formation" value={data.intituleFormation} />
        <LigneChamp label="Début de la session" value={data.debutSession} />
        <LigneChamp
          label={p.saisieAdmin ? "Saisie enregistrée le" : "Réponse enregistrée le"}
          value={`${data.reponduLe}, ${data.chronologie}`}
        />
        <Paragraphe>{`Pièce tirée le ${data.tireeLe}.`}</Paragraphe>
        {p.saisieAdmin ? (
          <Paragraphe gras>
            Éléments saisis par l&apos;organisme, et non par le ou la stagiaire : ils ne valent pas
            réponse du stagiaire.
          </Paragraphe>
        ) : null}

        {p.saisieAdmin ? (
          <Section title="Contenu saisi par l'organisme">
            <Reponse question="Objectifs atteints" valeur={p.saisieOrganisme.objectifsAtteints} />
            <Reponse question="Points forts" valeur={p.saisieOrganisme.pointsForts} />
            <Reponse question="Axes d'amélioration" valeur={p.saisieOrganisme.axesAmelioration} />
            <Reponse question="Commentaire" valeur={p.saisieOrganisme.commentaire} />
          </Section>
        ) : (
          <>
            <Section title="Contexte professionnel">
              <Reponse question="Fonction" valeur={p.fonction} />
              <Reponse question="Secteur d'activité" valeur={p.secteur} />
              <Reponse question="Outils d'IA déjà utilisés" valeur={p.outilsUtilises} />
              <Reponse question="Fréquence d'usage" valeur={p.frequenceUsage} />
            </Section>

            <Section title="Niveau déclaré sur les objectifs de la formation">
              {p.niveaux.length === 0 ? (
                <TexteReponse>{NON_RENSEIGNE}</TexteReponse>
              ) : (
                p.niveaux.map((n) => (
                  <LigneNiveau key={n.objectif} objectif={n.objectif} libelle={n.libelle} />
                ))
              )}
            </Section>

            <Section title="Besoins et attentes">
              <Reponse question="Attentes exprimées" valeur={p.attentes} />
              <Reponse question="Tâche du quotidien à traiter" valeur={p.tacheVisee} />
            </Section>
          </>
        )}

        <Section title="Besoin d'adaptation">
          <Reponse
            question="Besoin d'adaptation déclaré"
            valeur={libelleBesoinAdaptation(p.besoinAdaptation, p.saisieAdmin)}
          />
          {/* Seulement après « Oui » : sans besoin déclaré, rien à signaler. */}
          {p.besoinAdaptation === true && p.precisionDansLaReponse ? (
            <Reponse question="Précision" valeur={PRECISION_DANS_LA_REPONSE} />
          ) : null}
        </Section>

        <Encadre>
          {origine} Droit d&apos;accès :{" "}
          {identite.dpoEmail || identite.email || "contact@formation"}.
        </Encadre>
      </PageCharte>
    </Document>
  );
}
