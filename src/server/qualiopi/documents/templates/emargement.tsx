/**
 * Qualiopi — Template PDF : Feuille d'émargement présentiel.
 *
 * Tableau participants : Nom-Prénom / Entreprise / Signature matin /
 * Signature après-midi / Paraphe formateur / Observations.
 * Mention de certification + signature formateur + visa responsable pédagogique.
 * Mention de conservation exprimée par critère (relation, puis délais légaux).
 *
 * Dessin charte v3 (REFONTE-511) ; la version 1 est archivée. Lisible en noir et blanc : cases
 * fermées et noires, hautes de 38 pt.
 *
 * NE PAS "use client" — rendu serveur exclusif (@react-pdf/renderer).
 */

import React from "react";
import { View } from "@react-pdf/renderer";
import * as V3 from "../charte/v3/formation";
import { CadreSignature, Corps, Note, PieceSession, Tableau, Titre } from "../charte/v3/session";
import type { OrganismeIdentite } from "@/server/qualiopi/documents/organisme";

// ============================================================
// Types
// ============================================================

export interface EmargementParticipant {
  nom: string;
  entreprise?: string;
}

/** Une case d'émargement, telle qu'elle sera imprimée. */
export interface EmargementCase {
  /** En-tête de colonne, ex. « Matin (09:00–13:00) ». */
  entete: string;
  /** Valeur imprimée : heure de signature, écart éventuel, ou vide. */
  valeurs: string[];
}

/** Une journée réellement animée. */
export interface EmargementJournee {
  dateLisible: string;
  horaires: string;
  formateurNom: string;
  modules: string[];
  entetes: string[];
  lignes: Array<{
    nom: string;
    entreprise: string;
    /** Une entrée par demi-journée, dans l'ordre des `entetes`. */
    cases: string[];
    /** Ancrage de chaîne — voir `feuille-pdf.ts`. */
    ancrage: string;
  }>;
  /**
   * Contresignatures du formateur pour la journée, une ligne lisible par
   * demi-journée contresignée. Exigence « stagiaire ET formateur »
   * (CAA Nantes 20/04/2021). Vide = journée non contresignée, affichée comme
   * telle plutôt que masquée.
   */
  contresignatures: string[];
  /**
   * Demi-journées de ce jour SANS contresignature formateur (libellés). Non
   * vide → la journée est INCOMPLÈTE, y compris si d'autres demi-journées le
   * sont : une journée à moitié contresignée ne doit pas passer pour complète.
   */
  contresignaturesManquantes: string[];
}

export interface EmargementData {
  numero: string;
  estCopie?: boolean;
  /**
   * Mention d'un TIRAGE À JOUR — « Réimpression à jour du …, pièce d'origine :
   * …, émise le … ». Absente sur la pièce officielle du registre.
   *
   * 🔴 X-documents-pdf-01. Le tirage emprunte le numéro de la pièce du registre ;
   * posé à côté d'elle dans un dossier d'audit, rien SUR LE PDF ne disait qu'il
   * était une réimpression ni quand il avait été tiré. Lu seul, il ressemblait
   * à une feuille émise avant la session portant des signatures postérieures :
   * l'apparence d'une pièce antidatée. Construite par `emargement-tirage.ts`.
   */
  reimpression?: string;
  intituleFormation: string;
  numeroSession: string;
  lieu: string;
  nda: string;
  /**
   * Journées RÉELLEMENT animées, avec leurs horaires réels.
   *
   * 🔴 Remplace l'ancien couple `date` + `horaires` codé en dur à
   * « 09h00–17h00 » : sur une session de plusieurs jours, la pièce était fausse.
   * `CAA Nantes 20/04/2021` sanctionne précisément les feuilles sans horaires
   * exacts et sans nom de formateur.
   */
  journees: EmargementJournee[];
  /** Total de signatures au tirage — l'ancre globale du document. */
  totalSignatures: number;
  /** Nombre de lignes vides à ajouter après les participants (défaut 3). */
  lignesVides?: number;
}

// ============================================================
// Composant
// ============================================================

export function EmargementPdf({
  data,
  identite,
}: {
  data: EmargementData;
  identite: OrganismeIdentite;
}): React.ReactElement {
  const lignesVides = data.lignesVides ?? 3;

  // Une SEULE demi-journée non contresignée suffit : le commentaire de
  // `contresignaturesManquantes` le dit déjà — « une journée à moitié
  // contresignée ne doit pas passer pour complète ».
  const feuilleIncomplete = data.journees.some((j) => j.contresignaturesManquantes.length > 0);

  const contresignature = (valeur: string, manquante = false) => (
    <V3.Champ
      libelle="Contresignature formateur"
      valeur={valeur}
      obligatoire={manquante}
      style={{ marginBottom: 3 }}
    />
  );

  const cloture = (
    <View wrap={false}>
      {/* Certification des présences.

            🔴 2026-08-25, cahier D9-1 — cette phrase était imprimée
            INCONDITIONNELLEMENT, y compris sur une feuille où le bloc
            ci-dessus venait d'écrire « Non contresignée (…) — feuille
            incomplète ». La pièce se contredisait sur la même page : elle
            déclarait exact un relevé qu'elle qualifiait elle-même d'incomplet.

            La donnée était pourtant déjà là — `contresignaturesManquantes` est
            une propriété du gabarit, alimentée par `emargement-tirage.ts`. La
            phrase ne la consultait simplement pas.

            ⚠️ On ne RETIRE pas la certification : une feuille complète doit
            certifier, c'est ce qui lui donne sa valeur probante. On la remplace
            par un constat NOMMÉ — un blanc à cet endroit se confondrait avec un
            défaut d'impression.

            ⚠️ Et le constat ne commence PAS par « Je certifie … sous réserve » :
            un lecteur pressé retient la première proposition. Sur une feuille
            incomplète, l'organisme ne PEUT PAS certifier l'exactitude — le
            formateur n'a pas contresigné. On le dit dans cet ordre-là. */}
      <Corps style={[V3.styles.texte, V3.styles.gras, { marginTop: 6, marginBottom: 8 }]}>
        {feuilleIncomplete
          ? "FEUILLE INCOMPLÈTE — les demi-journées signalées ci-dessus n'ont pas été contresignées par le formateur. L'exactitude des présences ne peut pas être certifiée pour ces demi-journées."
          : "Je certifie l'exactitude des présences enregistrées sur ce document."}
      </Corps>

      {/* Zone de signatures. La signature du formateur est portée PAR JOURNÉE
            ci-dessus (contresignature électronique, horodatée). Cet encadré
            recueille le visa du responsable pédagogique et sert de repli manuel
            si une journée n'a pas pu être contresignée électroniquement. */}
      <View style={{ flexDirection: "row", columnGap: 10 }}>
        <CadreSignature
          titre="Contresignature du formateur / de la formatrice"
          // Nom laissé VIDE (L11) : cette case est le repli manuel de N'IMPORTE
          // quelle journée non contresignée électroniquement. Y pré-imprimer le
          // formateur du 1er jour contredisait le signataire réel dès qu'un
          // autre jour (co-animation) l'utilisait.
          nom="Nom :"
          mention="Contresignée par journée ci-dessus, ou à défaut ici — Date :"
        />
        <CadreSignature titre="Visa du responsable pédagogique" nom="Nom :" mention="Date :" />
      </View>

      {/* Mention conservation.
            🔴 2026-09-30 — elle se réclamait de « l'article L.6353-9 », qui porte
            sur les informations demandées aux candidats, pas sur la conservation.
            Aucun article ne fixe cette durée : on la dit, sans citation.
            2026-10-11 — exprimée par critère plutôt qu'en durée fixe. */}
      <Note>
        Document à conserver pendant la relation, puis le temps des délais légaux de réclamation.
      </Note>
    </View>
  );

  return (
    <PieceSession
      docTitle="Feuille d'émargement — Présentiel"
      titre={{ debut: "Feuille d'émargement —", mot: "Présentiel" }}
      numero={data.numero}
      identite={identite}
      hauteurBandeau={104}
      {...(data.estCopie !== undefined ? { estCopie: data.estCopie } : {})}
    >
      {/* Tirage à jour : la pièce DIT ce qu'elle est, avant tout le reste. */}
      {data.reimpression !== undefined && (
        <View style={V3.styles.avis} wrap={false}>
          <Corps style={V3.styles.avisTitre}>
            TIRAGE À JOUR — ce document n&apos;est pas la pièce d&apos;origine
          </Corps>
          <Corps style={V3.styles.avisTexte}>{data.reimpression}</Corps>
        </View>
      )}

      {/* En-tête de session */}
      <V3.Carte titre="Informations de la session" insecable={false} style={{ marginBottom: 6 }}>
        <V3.Grille colonnes={2}>
          <V3.Champ libelle="Formation" valeur={data.intituleFormation} />
          <V3.Champ libelle="Lieu" valeur={data.lieu} />
        </V3.Grille>
        <V3.Grille colonnes={3}>
          <V3.Champ libelle="Session" valeur={data.numeroSession} />
          {/* Ligne omise tant que le numéro de déclaration n'existe pas. */}
          {(data.nda || identite.nda).trim() ? (
            <V3.Champ libelle="NDA organisme" valeur={(data.nda || identite.nda).trim()} />
          ) : null}
          {/* Ancrage : ce nombre, figé dans un document numéroté et archivé,
              rend détectable la suppression des dernières signatures — que le
              chaînage seul ne voit pas. */}
          <V3.Champ
            libelle="Signatures enregistrées au tirage"
            valeur={String(data.totalSignatures)}
          />
        </V3.Grille>
      </V3.Carte>

      {/* Aucune journée : la certification et la mention de conservation restent imprimées. */}
      {data.journees.length === 0 ? cloture : null}

      {/* Un tableau PAR JOURNÉE : une session de trois jours produit trois
          tableaux, chacun avec ses horaires réels et son formateur. */}
      {data.journees.map((journee, index) => (
        <React.Fragment key={`${journee.dateLisible}-${index}`}>
          <Tableau
            quadrille
            hauteur={38}
            paquet={8}
            hauteurAvant={90}
            hauteurApres={
              40 * (journee.contresignatures.length + 1) +
              (index === data.journees.length - 1 ? 170 : 0)
            }
            avant={
              <>
                <Titre
                  texte={`${journee.dateLisible} — ${journee.horaires} (heure de Paris)`}
                  presence={0}
                />
                <V3.Grille colonnes={2}>
                  <V3.Champ
                    libelle="Formateur / Formatrice"
                    valeur={journee.formateurNom}
                    obligatoire
                  />
                  {journee.modules.length > 0 && (
                    <V3.Champ libelle="Modules couverts" valeur={journee.modules.join(" · ")} />
                  )}
                </V3.Grille>
              </>
            }
            colonnes={[
              { entete: "Nom — Prénom", flex: 2.4 },
              { entete: "Entreprise", flex: 2.3 },
              ...journee.entetes.map((e) => ({ entete: e, flex: 2.1, centre: true })),
              { entete: "Réf. signature", flex: 1.9, centre: true },
            ]}
            apres={
              <>
                {/* Signature du formateur, exigée EN PLUS de celle des stagiaires
              (CAA Nantes 20/04/2021). Chaque demi-journée doit être
              contresignée : on liste celles qui le sont ET on signale
              nommément celles qui manquent — une journée à moitié contresignée
              reste INCOMPLÈTE (H2). */}
                <View wrap={false}>
                  {journee.contresignatures.map((c) => (
                    <View key={c}>{contresignature(c)}</View>
                  ))}
                  {journee.contresignaturesManquantes.length > 0 &&
                    contresignature(
                      `Non contresignée (${journee.contresignaturesManquantes.join(", ")}) — feuille incomplète.`,
                      true,
                    )}
                </View>
                {index === data.journees.length - 1 ? cloture : null}
              </>
            }
            lignes={[
              ...journee.lignes.map((l) => [
                l.nom,
                l.entreprise,
                ...journee.entetes.map((_, i) => l.cases[i] ?? ""),
                l.ancrage,
              ]),
              ...Array.from({ length: lignesVides }, () => [""]),
            ]}
          />
        </React.Fragment>
      ))}
    </PieceSession>
  );
}
