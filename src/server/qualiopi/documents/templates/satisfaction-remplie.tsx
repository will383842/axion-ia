/**
 * Qualiopi — Template PDF : questionnaire de satisfaction RÉPONDU, nominatif et
 * daté de la réponse.
 *
 * 🔴 Constat du dossier ZIP du 2026-09-30. L'indicateur 30 n'y avait AUCUNE
 * preuve de recueil : la seule pièce « satisfaction » était le gabarit vierge
 * (`satisfaction.tsx`). Cette pièce-ci ne porte QUE ce qui a été enregistré —
 * note, commentaire, et pour une saisie de l'organisme ce qu'il a saisi — avec
 * l'instant de la réponse. Une question sans réponse l'écrit (« Non
 * renseigné ») : rien n'est complété, rien n'est déduit.
 *
 * Même modèle que `positionnement-rempli.tsx` : une saisie par l'organisme est
 * titrée comme telle et ne vaut pas réponse du stagiaire.
 *
 * Ce n'est PAS une pièce du registre (`DocumentGenere`) : elle est rendue à la
 * volée depuis la base au moment de constituer le dossier.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { Document, View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

const NON_RENSEIGNE = "Non renseigné";

export interface SatisfactionRemplieData {
  /** Référence stable de la pièce (dérivée de l'identifiant du questionnaire). */
  reference: string;
  /** « à chaud » (fin de session) ou « à froid » (après la session). */
  moment: "chaud" | "froid";
  nomStagiaire: string;
  intituleFormation: string;
  /** Début et fin de la session, date et heure de Paris. */
  debutSession: string;
  finSession: string;
  /** Instant de la réponse, date et heure de Paris. */
  reponduLe: string;
  /** Instant RÉEL du tirage de la pièce, date et heure de Paris. Jamais antidaté. */
  tireeLe: string;
  saisieOrganisme: boolean;
  /** Note globale /5 — `null` si non renseignée. */
  noteGlobale: number | null;
  commentaire: string | null;
  objectifsAtteints: string | null;
  pointsForts: string | null;
  axesAmelioration: string | null;
}

function Reponse({ question, valeur }: { question: string; valeur: string | null }) {
  return (
    <View style={{ marginBottom: 6 }}>
      <V3.T style={V3.styles.libelle}>{question}</V3.T>
      <V3.T style={[V3.styles.texte, { marginBottom: 0 }]}>{valeur ?? NON_RENSEIGNE}</V3.T>
    </View>
  );
}

export function SatisfactionRempliePdf({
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
      {V3.PageFormation({
        docTitle,
        titre: data.saisieOrganisme
          ? { debut: `Satisfaction ${moment} — saisie par`, mot: "l'organisme" }
          : { debut: `Questionnaire de satisfaction ${moment} —`, mot: "réponses" },
        numero: data.reference,
        identite,
        hauteurBandeau: 170,
        children: (
          <>
            <V3.Carte>
              <V3.Champ libelle="Stagiaire" valeur={data.nomStagiaire} />
              <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
              <V3.Grille colonnes={2}>
                <V3.Champ
                  libelle="Session"
                  valeur={`du ${data.debutSession} au ${data.finSession}`}
                />
                <V3.Champ
                  libelle={
                    data.saisieOrganisme ? "Saisie enregistrée le" : "Réponse enregistrée le"
                  }
                  valeur={data.reponduLe}
                />
              </V3.Grille>
              <V3.T>{`Pièce tirée le ${data.tireeLe}.`}</V3.T>
              {data.saisieOrganisme ? (
                <V3.T style={[V3.styles.texte, V3.styles.gras]}>
                  Éléments saisis par l&apos;organisme, et non par le ou la stagiaire : ils ne
                  valent pas réponse du stagiaire.
                </V3.T>
              ) : null}
            </V3.Carte>

            <V3.Carte titre="Appréciation" teinte="peche" insecable={false}>
              <Reponse
                question="Note globale"
                valeur={data.noteGlobale !== null ? `${data.noteGlobale}/5` : null}
              />
              <Reponse question="Commentaire" valeur={data.commentaire} />
            </V3.Carte>

            {data.saisieOrganisme ||
            data.objectifsAtteints !== null ||
            data.pointsForts !== null ||
            data.axesAmelioration !== null ? (
              <V3.Carte titre="Détail" teinte="rose" insecable={false}>
                <Reponse question="Objectifs atteints" valeur={data.objectifsAtteints} />
                <Reponse question="Points forts" valeur={data.pointsForts} />
                <Reponse question="Axes d'amélioration" valeur={data.axesAmelioration} />
              </V3.Carte>
            ) : null}

            <V3.T style={V3.styles.note}>
              {origine} Droit d&apos;accès :{" "}
              {identite.dpoEmail || identite.email || "contact@formation"}.
            </V3.T>
          </>
        ),
      })}
    </Document>
  );
}
