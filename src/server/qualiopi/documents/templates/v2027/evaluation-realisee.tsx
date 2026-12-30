/**
 * Qualiopi — Évaluation finale RÉALISÉE, nominative et datée, charte v2 (refonte 2027, lot P4).
 *
 * Même texte que `../evaluation-realisee.tsx` : n'imprime que ce qui est en base (score, niveau global,
 * réussite, notes par compétence, recommandations, date), jamais recalculé ici. Pièce rendue à la
 * volée au moment de constituer le dossier, hors registre. Types réexportés de la pièce actuelle.
 *
 * ⛔ Non émise : rien n'importe ce fichier hors tests et spécimens.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document } from "@react-pdf/renderer";
import { Encadre, Tableau } from "@/server/qualiopi/documents/charte/v2";
import { LigneChamp, PageCharte } from "./page-2027";
import { Paragraphe, Section } from "./blocs-formation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import type { EvaluationRealiseeData } from "@/server/qualiopi/documents/templates/evaluation-realisee";

export type {
  CompetenceEvaluee,
  EvaluationRealiseeData,
} from "@/server/qualiopi/documents/templates/evaluation-realisee";

const NIVEAU_LABELS: Record<EvaluationRealiseeData["niveauGlobal"], string> = {
  non_acquis: "Non acquis",
  partiellement_acquis: "Partiellement acquis",
  acquis: "Acquis",
};

const NOTE_LABELS: Record<1 | 2 | 3, string> = {
  1: "1 — Non acquis",
  2: "2 — En cours",
  3: "3 — Acquis",
};

export function EvaluationRealiseePdf2027({
  data,
  identite,
}: {
  data: EvaluationRealiseeData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  return (
    <Document>
      <PageCharte
        docTitle="Évaluation finale des acquis — résultat"
        docNumber={data.reference}
        identite={identite}
      >
        <LigneChamp label="Stagiaire" value={data.nomStagiaire} />
        <LigneChamp label="Formation" value={data.intituleFormation} />
        <LigneChamp label="Évaluation réalisée le" value={data.evalueeLe} />
        <Paragraphe>{`Pièce tirée le ${data.tireeLe}.`}</Paragraphe>

        <Section title="Résultat">
          <LigneChamp
            label="Score"
            value={`${data.scoreObtenu} / ${data.scoreMax} (${data.scorePct} %)`}
          />
          <LigneChamp label="Niveau global" value={NIVEAU_LABELS[data.niveauGlobal]} />
          <LigneChamp label="Réussite" value={data.reussite ? "Oui" : "Non"} />
        </Section>

        {data.competences.length > 0 ? (
          <Section title="Compétences évaluées — barème : 1 Non acquis | 2 En cours | 3 Acquis">
            <Tableau
              columns={[
                { key: "competence", header: "Compétence", flex: 4 },
                { key: "note", header: "Note /3", flex: 2 },
                { key: "observations", header: "Observations", flex: 3 },
              ]}
              rows={data.competences.map((c) => ({
                competence: c.libelle,
                note: c.note !== undefined ? NOTE_LABELS[c.note] : "Non notée",
                observations: c.observations ?? "",
              }))}
            />
          </Section>
        ) : null}

        <Section title="Recommandations">
          <Paragraphe>{data.recommandations ?? "Non renseigné"}</Paragraphe>
        </Section>

        <Encadre>
          Pièce établie à partir de l&apos;évaluation finale enregistrée — Indicateur Qualiopi 11.
          Droit d&apos;accès : {identite.dpoEmail || identite.email || "contact@formation"}.
        </Encadre>
      </PageCharte>
    </Document>
  );
}
