/**
 * Qualiopi — Template PDF : évaluation finale RÉALISÉE, nominative et datée.
 *
 * 🔴 Constat du dossier ZIP du 2026-09-30. L'indicateur 11 n'y était prouvé
 * que par la grille d'évaluation du registre — une pièce qui, tirée avant
 * l'évaluation, reste un formulaire à compléter. Cette pièce-ci porte le
 * RÉSULTAT enregistré (`EvaluationAcquis`) : score, niveau global, réussite,
 * notes par compétence, recommandations, et la date de l'évaluation.
 *
 * Elle n'imprime que ce qui est en base : le niveau global et la réussite sont
 * ceux qui ont été enregistrés, jamais recalculés ici.
 *
 * Ce n'est PAS une pièce du registre (`DocumentGenere`) : elle est rendue à la
 * volée depuis la base au moment de constituer le dossier.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { Corps, Note, PieceSession, Rubrique, Tableau, Titre } from "../charte/v3/session";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

export interface CompetenceEvaluee {
  libelle: string;
  /** 1 non acquis, 2 en cours, 3 acquis — absente si la compétence n'est pas notée. */
  note?: 1 | 2 | 3;
  observations?: string;
}

export interface EvaluationRealiseeData {
  /** Référence stable de la pièce (dérivée de l'identifiant de l'évaluation). */
  reference: string;
  nomStagiaire: string;
  intituleFormation: string;
  /** Date de l'évaluation, date et heure de Paris. */
  evalueeLe: string;
  /** Instant RÉEL du tirage de la pièce, date et heure de Paris. */
  tireeLe: string;
  scoreObtenu: number;
  scoreMax: number;
  scorePct: number;
  niveauGlobal: "non_acquis" | "partiellement_acquis" | "acquis";
  reussite: boolean;
  competences: CompetenceEvaluee[];
  recommandations: string | null;
}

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

export function EvaluationRealiseePdf({
  data,
  identite,
}: {
  data: EvaluationRealiseeData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  return (
    <PieceSession
      docTitle="Évaluation finale des acquis — résultat"
      titre={{ debut: "Évaluation finale des acquis —", mot: "résultat" }}
      numero={data.reference}
      identite={identite}
    >
      <V3.Carte teinte="peche" insecable={false}>
        <V3.Grille colonnes={2}>
          <V3.Champ libelle="Stagiaire" valeur={data.nomStagiaire} />
          <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
        </V3.Grille>
        <V3.Champ libelle="Évaluation réalisée le" valeur={data.evalueeLe} />
        <Corps style={V3.styles.note}>{`Pièce tirée le ${data.tireeLe}.`}</Corps>
      </V3.Carte>

      <Rubrique titre="Résultat">
        <V3.Carte teinte="safran">
          <V3.Grille colonnes={3}>
            <V3.Champ
              libelle="Score"
              valeur={`${data.scoreObtenu} / ${data.scoreMax} (${data.scorePct} %)`}
            />
            <V3.Champ libelle="Niveau global" valeur={NIVEAU_LABELS[data.niveauGlobal]} />
            <V3.Champ libelle="Réussite" valeur={data.reussite ? "Oui" : "Non"} />
          </V3.Grille>
        </V3.Carte>
      </Rubrique>

      {data.competences.length > 0 ? (
        <Tableau
          avant={
            <Titre
              texte="Compétences évaluées — barème : 1 Non acquis | 2 En cours | 3 Acquis"
              fond={C.framboise}
              presence={0}
            />
          }
          colonnes={[
            { entete: "Compétence", flex: 4 },
            { entete: "Note /3", flex: 2, centre: true },
            { entete: "Observations", flex: 3 },
          ]}
          paquet={4}
          lignes={data.competences.map((c) => [
            c.libelle,
            c.note !== undefined ? NOTE_LABELS[c.note] : "Non notée",
            c.observations ?? "",
          ])}
        />
      ) : null}

      <Rubrique titre="Recommandations" fond={V3.PEP_VERT}>
        <Corps>{data.recommandations ?? "Non renseigné"}</Corps>
      </Rubrique>

      <Note>
        Pièce établie à partir de l&apos;évaluation finale enregistrée — Indicateur Qualiopi 11.
        Droit d&apos;accès : {identite.dpoEmail || identite.email || "contact@formation"}.
      </Note>
    </PieceSession>
  );
}
