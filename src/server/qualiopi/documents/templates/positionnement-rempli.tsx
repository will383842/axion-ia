/**
 * Qualiopi — Template PDF : positionnement REMPLI, nominatif et daté.
 *
 * 🔴 Constat C2-03 (audit initial 2026-09-14). La seule pièce « positionnement »
 * que l'outil produisait était le gabarit vierge (`positionnement.tsx`) : cases
 * à cocher et lignes vides, sans nom ni réponse. Le dossier d'audit la
 * présentait aux indicateurs 4 et 8 — un formulaire vierge à la place de la
 * preuve qu'un besoin a été recueilli.
 *
 * Cette pièce-ci ne porte QUE ce qui a été enregistré, lu par
 * `lirePositionnement`, avec l'instant de la réponse et le début de la session
 * pour que la chronologie se lise sans rien recouper. Une question sans réponse
 * l'écrit (« Non renseigné ») : rien n'est complété, rien n'est déduit.
 *
 * 🔴 Relectures de la PR 1090 :
 *   · la précision d'un besoin d'adaptation (donnée de santé, lecture réservée
 *     au super-administrateur) n'y figure JAMAIS, ni en clair ni déchiffrée.
 *     Une ligne « Précision » n'apparaît que si la RÉPONSE déclare un besoin
 *     (« Oui ») ET atteste qu'une précision a été saisie. Rien de la FICHE
 *     stagiaire n'y figure, pas même l'existence d'un détail : cette pièce part
 *     dans le ZIP remis à l'auditrice (minimisation). Seul l'écran de la
 *     console, réservé à l'administration, porte cette mention ;
 *   · l'indicateur 10 n'est cité que pour une réponse du portail portant la
 *     question du besoin, arrivée AVANT le début (règle de la PR 1083) ;
 *   · une saisie par l'organisme est titrée comme telle et restitue ce que
 *     l'organisme a saisi.
 *
 * Ce n'est PAS une pièce du registre (`DocumentGenere`) : elle est rendue à la
 * volée depuis la base au moment de constituer le dossier, comme les registres.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CHARTE3_COULEURS as C } from "../charte/v3/couleurs";
import { Corps, Note, PieceSession, Titre, Txt } from "../charte/v3/session";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";
import {
  libelleBesoinAdaptation,
  PRECISION_DANS_LA_REPONSE,
  type PositionnementLu,
} from "@/server/qualiopi/positionnement/lecture-positionnement";

const NON_RENSEIGNE = "Non renseigné";

export interface PositionnementRempliData {
  /** Référence stable de la pièce (dérivée de l'identifiant du questionnaire). */
  reference: string;
  nomStagiaire: string;
  intituleFormation: string;
  /** Début de la session, date et heure de Paris. */
  debutSession: string;
  /** Instant de la réponse, date et heure de Paris. */
  reponduLe: string;
  /** « avant / après le début de la session » (`chronologieReponse`). */
  chronologie: string;
  /** Même prédicat que `chronologie` (`reponseAvantDebut`). */
  reponduAvantDebut: boolean;
  /** Instant RÉEL du tirage de la pièce, date et heure de Paris. Jamais antidaté. */
  tireeLe: string;
  // ⚠️ Aucune donnée de la FICHE stagiaire : la pièce part dans le dossier
  // d'audit, elle ne révèle pas l'existence d'un détail de santé.
  positionnement: PositionnementLu;
}

/** Question et réponse. Une réponse longue se coupe d'une page à l'autre, jamais sa question. */
function Reponse({ question, valeur }: { question: string; valeur: string | null }) {
  const texte = valeur ?? NON_RENSEIGNE;
  return (
    <View style={{ marginBottom: 7 }} wrap={!V3.court(`${question} ${texte}`)}>
      <Txt style={V3.styles.libelle}>{question}</Txt>
      <Txt style={V3.styles.texte}>{texte}</Txt>
    </View>
  );
}

/** Rubrique : le titre reste avec sa première réponse. */
function Section({
  titre,
  fond = C.brique,
  children,
}: {
  titre: string;
  fond?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginBottom: 8 }}>
      <Titre texte={titre} fond={fond} presence={50} />
      {children}
    </View>
  );
}

export function PositionnementRempliPdf({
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
  // Règle de la PR 1083 : l'indicateur 10 ne se prouve que par une réponse du
  // bénéficiaire à la question du besoin, recueillie avant le début.
  const couvreIndicateur10 =
    !p.saisieAdmin && p.besoinAdaptation !== null && data.reponduAvantDebut;
  const origine = p.saisieAdmin
    ? "Pièce établie à partir des éléments saisis par l'organisme au questionnaire de positionnement — Indicateurs Qualiopi 4 et 8."
    : `Pièce établie à partir des réponses enregistrées au questionnaire de positionnement — Indicateurs Qualiopi ${couvreIndicateur10 ? "4, 8 et 10" : "4 et 8"}.`;

  return (
    <PieceSession
      docTitle={docTitle}
      titre={
        p.saisieAdmin
          ? { debut: "Positionnement — saisie par", mot: "l'organisme" }
          : { debut: "Positionnement à l'entrée —", mot: "réponses" }
      }
      numero={data.reference}
      identite={identite}
    >
      <V3.Carte teinte="peche" insecable={false}>
        <V3.Grille colonnes={2}>
          <V3.Champ libelle="Stagiaire" valeur={data.nomStagiaire} />
          <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
          <V3.Champ libelle="Début de la session" valeur={data.debutSession} />
          <V3.Champ
            libelle={p.saisieAdmin ? "Saisie enregistrée le" : "Réponse enregistrée le"}
            valeur={`${data.reponduLe}, ${data.chronologie}`}
          />
        </V3.Grille>
        <Corps style={V3.styles.note}>{`Pièce tirée le ${data.tireeLe}.`}</Corps>
        {p.saisieAdmin ? (
          <Corps style={[V3.styles.texte, V3.styles.gras]}>
            Éléments saisis par l&apos;organisme, et non par le ou la stagiaire : ils ne valent pas
            réponse du stagiaire.
          </Corps>
        ) : null}
      </V3.Carte>

      {p.saisieAdmin ? (
        <Section titre="Contenu saisi par l'organisme">
          <Reponse question="Objectifs atteints" valeur={p.saisieOrganisme.objectifsAtteints} />
          <Reponse question="Points forts" valeur={p.saisieOrganisme.pointsForts} />
          <Reponse question="Axes d'amélioration" valeur={p.saisieOrganisme.axesAmelioration} />
          <Reponse question="Commentaire" valeur={p.saisieOrganisme.commentaire} />
        </Section>
      ) : (
        <>
          <Section titre="Contexte professionnel">
            <V3.Grille colonnes={2}>
              <Reponse question="Fonction" valeur={p.fonction} />
              <Reponse question="Secteur d'activité" valeur={p.secteur} />
              <Reponse question="Outils d'IA déjà utilisés" valeur={p.outilsUtilises} />
              <Reponse question="Fréquence d'usage" valeur={p.frequenceUsage} />
            </V3.Grille>
          </Section>

          <Section titre="Niveau déclaré sur les objectifs de la formation" fond={C.framboise}>
            {p.niveaux.length === 0 ? (
              <Txt>{NON_RENSEIGNE}</Txt>
            ) : (
              p.niveaux.map((n) => (
                <View
                  key={n.objectif}
                  style={{
                    flexDirection: "row",
                    paddingVertical: 3,
                    borderBottomWidth: 0.85,
                    borderBottomColor: C.filet,
                  }}
                  wrap={!V3.court(n.objectif)}
                >
                  <View style={{ flex: 1, paddingRight: 8 }}>
                    <Txt style={[V3.styles.texte, { marginBottom: 0 }]}>{n.objectif}</Txt>
                  </View>
                  <View style={{ width: 150 }}>
                    <Txt style={[V3.styles.texte, V3.styles.gras, { marginBottom: 0 }]}>
                      {n.libelle}
                    </Txt>
                  </View>
                </View>
              ))
            )}
          </Section>

          <Section titre="Besoins et attentes" fond={V3.PEP_VERT}>
            <Reponse question="Attentes exprimées" valeur={p.attentes} />
            <Reponse question="Tâche du quotidien à traiter" valeur={p.tacheVisee} />
          </Section>
        </>
      )}

      {/* La dernière rubrique et la mention d'origine vont ensemble : pas de page pour une mention. */}
      <View wrap={false}>
        <Section titre="Besoin d'adaptation" fond={C.prune}>
          <Reponse
            question="Besoin d'adaptation déclaré"
            valeur={libelleBesoinAdaptation(p.besoinAdaptation, p.saisieAdmin)}
          />
          {/* Seulement après « Oui » : sans besoin déclaré, rien à signaler. */}
          {p.besoinAdaptation === true && p.precisionDansLaReponse ? (
            <Reponse question="Précision" valeur={PRECISION_DANS_LA_REPONSE} />
          ) : null}
        </Section>

        <Note>
          {origine} Droit d&apos;accès :{" "}
          {identite.dpoEmail || identite.email || "contact@formation"}.
        </Note>
      </View>
    </PieceSession>
  );
}
