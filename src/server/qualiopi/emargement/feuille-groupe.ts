/**
 * Qualiopi T13 — Feuille d'émargement d'un GROUPE, pour l'écran formateur.
 *
 * L'inverse de `portail-queries.ts` : là, un stagiaire voyait ses propres
 * demi-journées ; ici, un formateur voit une demi-journée pour tout son groupe.
 * C'est le geste réel en salle — on est le 10 juin à midi, on fait signer les
 * douze présents, puis on passe à l'après-midi.
 *
 * ⚠️ POLITIQUE DE CHAMPS — reprise de l'étape B, non négociable : jamais
 * d'e-mail de stagiaire, jamais de détail handicap, jamais de consentement. Le
 * formateur a besoin d'un nom pour reconnaître qui est devant lui, rien de plus.
 *
 * Stub-safe : retourne `null` au build SSG.
 */

import { prisma } from "@/lib/prisma";
import { parisDateISO } from "@/server/qualiopi/presence/time";
import type { DemiJourneeLabel } from "@/server/qualiopi/presence/types";
import { demiJourneeCommencee } from "./creneaux-signables";
import {
  MENTION_VERSION,
  MENTION_VERSION_CONTRESIGNATURE,
  mentionComplete,
  mentionCompleteContresignature,
  type VersionMention,
  type VersionMentionContresignature,
} from "./mentions";
import { whereSessionsDuFormateur } from "@/server/formateur/collectif-queries";

export interface LigneGroupe {
  creneauId: string;
  enrollmentId: string;
  stagiaireNom: string;
  /** Statut de l'inscription — un abandon reste visible, c'est le contexte de séance. */
  statut: string;
  etat: "signable" | "deja_signe" | "pas_encore_commence";
}

export interface DemiJourneeGroupe {
  cle: string;
  date: string;
  demiJournee: DemiJourneeLabel;
  jourLisible: string;
  demiJourneeLisible: string;
  horaires: string;
  formateurNom: string;
  commencee: boolean;
  /**
   * Le formateur CONNECTÉ a-t-il déjà contresigné cette demi-journée ?
   *
   * La contresignature est la signature du formateur exigée EN PLUS de celle du
   * stagiaire (CAA Nantes 20/04/2021) : sans elle, la feuille est insuffisamment
   * probante. Propre à chaque formateur — en co-animation, chacun contresigne la
   * sienne.
   */
  contresigneeParMoi: boolean;
  /**
   * Texte présenté au signataire pour CETTE demi-journée.
   *
   * 🔴 L'écran formateur n'en affichait aucune, alors que la base enregistre
   * `mentionVersion` : elle affirmait un texte que personne n'avait jamais vu.
   * L'information RGPD (art. 13) est due au moment où l'on collecte le tracé et
   * les empreintes d'IP et de navigateur.
   */
  mentions: string[];
  /** Version de `mentions`, renvoyée par l'écran avec la signature du stagiaire. */
  mentionVersion: VersionMention;
  /**
   * Texte présenté au FORMATEUR qui contresigne cette demi-journée.
   *
   * 🔴 2026-08-24, cahier D3-3 — il n'existait pas : l'écran de contresignature
   * réutilisait `mentions`, c'est-à-dire le texte du STAGIAIRE. Le formateur
   * lisait donc « J'atteste avoir suivi … » et, en finalité RGPD, « justifier de
   * votre assiduité ». Il n'a pas suivi la formation, il l'a animée.
   *
   * Le défaut venait d'un seul champ pour deux signataires : le même écran fait
   * signer les stagiaires sur le poste du formateur ET recueille la
   * contresignature. Les deux textes sont désormais distincts, et scellés sous
   * deux versions distinctes.
   */
  mentionsContresignature: string[];
  /** Version de `mentionsContresignature`, renvoyée par l'écran avec la contresignature. */
  mentionVersionContresignature: VersionMentionContresignature;
  lignes: LigneGroupe[];
}

const LIBELLE_DEMI: Record<DemiJourneeLabel, string> = {
  matin: "Matin",
  apres_midi: "Après-midi",
  journee: "Journée",
};

// Ordre de la journée. Trier sur la clé rangeait « apres_midi » avant « matin ».
const ORDRE_DEMI: Record<DemiJourneeLabel, number> = { matin: 0, apres_midi: 1, journee: 2 };

// 🔴 M3 — forme PHRASE de la demi-journée, pour la MENTION scellée (≠ l'en-tête
// d'écran, en casse titre). DOIT être IDENTIQUE à `portail-queries.ts` : la même
// `mention_version` (v1) ne peut pas correspondre à deux textes différents selon
// que le stagiaire signe sur son téléphone ou sur le poste du formateur.
const PHRASE_DEMI: Record<DemiJourneeLabel, string> = {
  matin: "la matinée",
  apres_midi: "l'après-midi",
  journee: "la journée",
};

// Avec l'ANNÉE, comme le portail : une mention sans année n'est pas restituable
// à l'identique.
function jourLisible(iso: string): string {
  return new Date(`${iso}T12:00:00Z`).toLocaleDateString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Toutes les demi-journées d'une session, chacune avec l'état de son groupe.
 *
 * Une demi-journée dont la journée n'est pas déclarée est ÉCARTÉE : sans
 * horaires réels, la signature serait refusée par le service, et l'afficher
 * laisserait le formateur croire à une panne.
 */
export async function lireFeuilleGroupe(
  sessionId: string,
  maintenant: Date,
  organisme: string,
  /** Formateur connecté : sert à savoir quelles demi-journées LUI reste à contresigner. */
  trainerId: string,
): Promise<DemiJourneeGroupe[] | null> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return null;

  // 🔴 L'APPARTENANCE SE VÉRIFIE ICI, pas chez l'appelant.
  //
  // Cette fonction recevait déjà `trainerId` — mais ne s'en servait QUE pour
  // filtrer les contresignatures déjà posées. Elle rendait donc les noms des
  // inscrits et les créneaux de N'IMPORTE QUELLE session. Elle était sûre
  // uniquement parce que son unique appelant gardait AVANT de l'appeler.
  //
  // ⚠️ Une sécurité qui repose sur l'ORDRE D'APPEL tient tant qu'il n'y a
  // qu'un appelant. Le Lot 7 va en multiplier ; le second qui inverserait
  // l'ordre ouvrirait la fuite sans qu'aucun test ne bouge, puisque le premier
  // continuerait de passer. On déplace donc la garde dans la lecture, comme le
  // fait déjà `lireKitFormateur`.
  //
  // La règle vient du SSOT `whereSessionsDuFormateur` : la recopier ici la
  // ferait diverger le jour où un troisième rôle d'intervenant apparaîtra.
  const session = await prisma.trainingSession.findFirst({
    where: { id: sessionId, ...whereSessionsDuFormateur(trainerId) },
    select: {
      titreSession: true,
      statut: true,
      formateurPrincipal: { select: { nom: true, prenom: true } },
      jours: {
        select: {
          date: true,
          heureDebut: true,
          heureFin: true,
          trainer: { select: { nom: true, prenom: true } },
        },
        orderBy: { date: "asc" },
      },
      // Contresignatures DÉJÀ posées par CE formateur — pour afficher « contresigné »
      // plutôt qu'un bouton qui échouerait sur l'index unique.
      emargementContresignatures: {
        where: { trainerId, revokedAt: null },
        select: { date: true, demiJournee: true },
      },
      enrollments: {
        // Un stagiaire EFFACÉ (droit à l'effacement) disparaît ; un abandon
        // reste, parce qu'il fait partie du contexte de la séance.
        where: { trainee: { deletedAt: null } },
        select: {
          id: true,
          statut: true,
          trainee: { select: { nom: true, prenom: true } },
          presences: {
            select: {
              id: true,
              date: true,
              demiJournee: true,
              emargementSignatures: { where: { revokedAt: null }, select: { id: true }, take: 1 },
            },
          },
        },
        orderBy: { trainee: { nom: "asc" } },
      },
    },
  });

  if (session === null) return null;

  const parJour = new Map(session.jours.map((j) => [parisDateISO(j.date), j] as const));
  // Ensemble des `date|demi-journée` que ce formateur a déjà contresignées.
  const contresigneesParMoi = new Set(
    session.emargementContresignatures.map((c) => `${parisDateISO(c.date)}|${c.demiJournee}`),
  );

  // Regroupement par (date, demi-journée) : c'est le grain auquel on travaille
  // en salle, pas le grain « un stagiaire, toutes ses dates ».
  const groupes = new Map<string, DemiJourneeGroupe>();

  for (const inscription of session.enrollments) {
    for (const creneau of inscription.presences) {
      const iso = parisDateISO(creneau.date);
      const jour = parJour.get(iso);
      if (jour === undefined) continue;

      const dj = creneau.demiJournee as DemiJourneeLabel;
      const cle = `${iso}|${dj}`;
      const horaires = `${jour.heureDebut}–${jour.heureFin}`;

      let groupe = groupes.get(cle);
      if (groupe === undefined) {
        const formateur = jour.trainer ?? session.formateurPrincipal;
        // Les MÊMES paramètres pour les deux textes : seule la formulation de
        // ce qui est attesté change entre le stagiaire et le formateur.
        const parametresMention = {
          formationIntitule: session.titreSession,
          jourLisible: jourLisible(iso),
          // Forme phrase alignée sur le portail (M3), pas l'en-tête d'écran.
          demiJourneeLisible: PHRASE_DEMI[dj],
          horaires,
          organisme,
        };
        groupe = {
          cle,
          date: iso,
          demiJournee: dj,
          jourLisible: jourLisible(iso),
          demiJourneeLisible: LIBELLE_DEMI[dj],
          horaires,
          formateurNom: formateur === null ? "" : `${formateur.prenom} ${formateur.nom}`.trim(),
          commencee: demiJourneeCommencee(
            {
              date: iso,
              demiJournee: dj,
              jourHeureDebut: jour.heureDebut,
              jourHeureFin: jour.heureFin,
            },
            maintenant,
          ),
          contresigneeParMoi: contresigneesParMoi.has(cle),
          mentions: mentionComplete(parametresMention, MENTION_VERSION),
          mentionVersion: MENTION_VERSION,
          // 🔴 Le texte du FORMATEUR, distinct de celui du stagiaire : il atteste
          //    avoir ANIMÉ la demi-journée, et sa finalité RGPD n'est pas de
          //    justifier une assiduité mais d'établir la réalité de l'action.
          mentionsContresignature: mentionCompleteContresignature(
            parametresMention,
            MENTION_VERSION_CONTRESIGNATURE,
          ),
          mentionVersionContresignature: MENTION_VERSION_CONTRESIGNATURE,
          lignes: [],
        };
        groupes.set(cle, groupe);
      }

      const dejaSigne = creneau.emargementSignatures.length > 0;
      groupe.lignes.push({
        creneauId: creneau.id,
        enrollmentId: inscription.id,
        stagiaireNom: `${inscription.trainee.prenom} ${inscription.trainee.nom}`.trim(),
        statut: inscription.statut,
        etat: dejaSigne ? "deja_signe" : groupe.commencee ? "signable" : "pas_encore_commence",
      });
    }
  }

  return [...groupes.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || ORDRE_DEMI[a.demiJournee] - ORDRE_DEMI[b.demiJournee],
  );
}
