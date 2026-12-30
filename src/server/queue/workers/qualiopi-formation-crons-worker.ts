// Worker BullMQ — Qualiopi Formation crons (T6 + T9).
//
// Queue unique `formation-crons` qui dispatche par `type`. Pattern miroir de
// `booking-crons-worker.ts` — 1 seule queue, handlers idempotents, fail-soft
// par entité.
//
// Jobs actifs (T6) :
//   - formation-crons.date-debut   : planifiee → en_cours quand dateDebut <= now
//   - formation-crons.cloture-auto : en_cours  → realisee quand dateFin + 24h <= now
//
// Jobs actifs (T9) :
//   - formation-crons.attestations-auto : scan sessions realisee → génère attestations
//     (+ lot 8B : certificats de réalisation, `documents/certificat-auto.ts`, éteint par défaut)
//                                         pour enrollments sans attestation (daily 09:00).
//
// Extension T15 (RAPPELS — hors T6) :
//   Rappels J-7/J-5 (convocation stagiaires), J+1 (satisfaction), J+30 (suivi)
//   sont des EMAILS. Ils seront câblés ici via de nouveaux types de job dans T15,
//   en utilisant le même dispatcher. Ajouter dans HANDLERS :
//     "formation-crons.rappel-j7"  : scan sessions planifiees J-7, enqueueEmail convocation
//     "formation-crons.rappel-satisfaction" : scan sessions realisees J+1, enqueueEmail satisfaction
//     "formation-crons.rappel-suivi"        : scan sessions realisees J+30, enqueueEmail suivi
//   Décision T6 : aucun stub ni mock — les handlers email seront réels à T15.

import { Worker } from "bullmq";
import {
  refusPaiementFacture,
  SELECT_LIENS_DEVIS_FACTURE,
} from "@/server/qualiopi/devis/retractation/garde-paiement";
import { pasSigneParLeClient } from "@/server/qualiopi/devis/pas-signe-par-le-client";
import { seuilExpirationDevis } from "@/server/qualiopi/devis/date-validite";
import { inscriptionsActives } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import {
  relancerEtExpirerMissions,
  statutsAccordConvocation,
} from "@/server/qualiopi/trainers/mission-formateur";
import { interrupteurAllume } from "@/server/qualiopi/formateurs-independants/interrupteur-allume";
import { accordRequis } from "@/server/qualiopi/trainers/delai-reponse-mission";
import {
  envoyerConvocationJ7Formateur,
  envoyerRappelJ1Formateur,
  FENETRE_CONVOCATION_J7_JOURS,
  FENETRE_RAPPEL_J1_HEURES,
} from "@/server/qualiopi/trainers/convocation-formateur";
import { preparerCopiesConvocationEntreprise } from "@/server/qualiopi/notifications/copies-convocation-entreprise";
import { getBullConnectionOrThrow } from "../connection";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import { prisma } from "@/lib/prisma";
import { assertSessionTransition } from "@/server/qualiopi/formations/state-machine";
import { resoudreDureeReelleACloture } from "@/server/qualiopi/presence/duree-reelle";
import {
  mesurerTraceCloture,
  clotureSansAucuneTrace,
} from "@/server/qualiopi/presence/trace-cloture";
// 🔴 2026-08-24, cahier D2 — CE SIGNAL MANQUAIT ICI, et c'est tout le défaut :
// la mesure était faite, le cas PARTIEL simplement jamais lu. La clôture
// manuelle le signalait ; celle-ci — le chemin dominant — non.
import { signalerClotureIncomplete } from "@/server/qualiopi/alertes/signal-cloture";
import {
  decideSessionTransitions,
  type SessionCronSnapshot,
} from "@/server/qualiopi/formations/crons";
import { resteReclamableCents } from "@/server/qualiopi/financements/facture-vivante";
import { getFinancementValidations } from "@/server/qualiopi/financements/validation-service";
import { STATUTS_FACTURE_OUVERTE } from "@/server/qualiopi/financements/statuts-facture";
import { calculerEcheanceFacture } from "@/server/qualiopi/financements/conditions-client";
import { palierPourJours, libellePalier } from "@/server/qualiopi/financements/relance-paliers";
// M7 — le MÊME résolveur que la chaîne d'envoi (`facturation-hub.ts`) : la
// proposition ne peut plus annoncer un débiteur que l'envoi contredirait.
import { resoudreDestinataireRelance } from "@/server/qualiopi/financements/relance-destinataire";
import { writeSessionTransition } from "@/server/qualiopi/formations/transition-helper";
import { verifierSanteEmails } from "@/server/email/health";
import type { TrainingSessionStatut } from "@/server/qualiopi/formations/types";
import type { Prisma } from "../../../../prisma/generated/client";
import { genererAttestationPourEnrollment } from "@/server/qualiopi/evaluations/attestation-service";
import { DELAI_EMISSION_SANS_EVALUATION_JOURS } from "@/server/qualiopi/alertes/delai-evaluation-finale";
import { invalidateIndicateursCache } from "@/server/qualiopi/indicateurs/service";
import {
  envoyerConvocation,
  envoyerPositionnement,
  envoyerRappelJ7,
  envoyerRappelJ1,
  envoyerSatisfactionJ1,
  envoyerSuiviJ30,
  envoyerRelanceQuestionnaire,
  envoyerEnqueteEntreprise,
} from "@/server/qualiopi/notifications/notifications-service";
import { synchroniserAlertes } from "@/server/qualiopi/alertes/alertes-service";
import { notifierAlertesGroupees } from "@/server/qualiopi/alertes/envoi-groupe";
// La MEME mesure que la regle d alerte rappel_j7_non_envoye : une seconde
// requete jumelle divergerait au premier changement de borne.
import { sessionsSansRappelJ7 } from "@/server/qualiopi/notifications/rappel-j7-manquant";
// Module PUR : LE prédicat d'envoi du rappel J-7, que la règle d'alerte rejoue
// passage par passage pour savoir si le rappel POUVAIT partir.
import {
  PLAFOND_RAPPEL_J7_MS,
  rappelJ7EnvoyableA,
} from "@/server/qualiopi/notifications/rappel-j7-possible";
// Module PUR (aucun Prisma) : la règle « ce lien est-il entre les mains de
// quelqu'un ? », partagée avec le service d'envoi.
import { whereJetonIntouchable } from "@/server/qualiopi/emargement/remise-lien";
import {
  gestePositionnement,
  HORIZON_JOURS,
} from "@/server/qualiopi/parcours/relance-positionnement";
import {
  passerDemandesListeStagiaires,
  positionnementsRetenusFauteDeConvention,
} from "@/server/qualiopi/positionnement/temps2";
import { passerRemisesAdaptation } from "@/server/qualiopi/adaptation/automatique/remises";
import { FACTURE_HORS_ESSAI } from "@/server/qualiopi/essai/perimetre";
import { chargerEtatsVerrou, dossierFige } from "@/server/qualiopi/sessions/verrou-dossier";

// ─────────────────────────────────────────────────────────────────────────────
// Types job
// ─────────────────────────────────────────────────────────────────────────────

export type FormationCronJobType =
  | "formation-crons.date-debut"
  | "formation-crons.cloture-auto"
  | "formation-crons.attestations-auto"
  // T15 — rappels lifecycle email
  | "formation-crons.rappel-j7"
  | "formation-crons.satisfaction-j1"
  | "formation-crons.suivi-j30"
  // Relances questionnaires sans réponse (J+3 puis J+10, plafond 2) — 2026-08-04
  | "formation-crons.relance-questionnaires"
  // Enquête satisfaction ENTREPRISE au contact client (J+30) — indicateur 30
  | "formation-crons.enquete-entreprise-j30"
  // T15 AGENT A — moteur d'alertes système (daily 07:00)
  | "formation-crons.alertes"
  // T17 CLUSTER 3 — convocation réglementaire J-5 (off.9)
  | "formation-crons.convocation-j5"
  // 2026-08-17 — recueil du POSITIONNEMENT avant l'entrée en formation (ind. 8).
  // ⚠️ Pas un compte à rebours : état + rattrapage, cf. `relance-positionnement.ts`.
  | "formation-crons.positionnement"
  // 2026-08-16 — liens de signature des sessions qui COMMENCENT aujourd'hui.
  // Envoyer un lien n'engage pas l'organisme (signer, si) : automatisable.
  | "formation-crons.liens-emargement-j0"
  // 2026-09-15 — DEMANDE de contresignature au formateur, à la fin d'une
  // journée signée par des stagiaires. La signature reste la sienne : seule la
  // demande est automatique, et ses rappels sont bornés.
  | "formation-crons.demandes-contresignature"
  // 2026-09-06 (ADR 0050) — remise des exemplaires signés que le hook de
  // complétion de signature n'a pas pu servir. Le bouton « Relancer la remise »
  // RESTE : ce cron couvre ce que personne ne va cliquer, parce qu'une pièce
  // COMPLÈTE disparaît de toutes les surfaces de rattrapage.
  //
  // ⚠️ Contrairement aux liens d'émargement, ceci ENGAGE : une convention part à
  // un vrai client. D'où les deux bornes exigées par l'ADR — un seuil au 01/09 et
  // un plafond par passage — et la garde de dépôt qui vérifie qu'elles y sont.
  | "formation-crons.exemplaires-non-transmis"
  // Hub facturation Phase 3 — marquage des factures en retard (STATUT SEUL,
  // AUCUN email : les relances sont 100 % manuelles, règle produit).
  | "formation-crons.factures-retard"
  // Hub facturation Phase 5 — génération des BROUILLONS des plans récurrents
  // (émission + envoi = clics admin, jamais automatiques).
  | "formation-crons.plans-recurrents"
  // Parcours vente — expiration des devis à dateValidite (SPEC_PART5 §D.10).
  | "formation-crons.devis-expiration"
  // Fraîcheur des offres d'emploi (Google for Jobs) — rappel Telegram hebdo
  // des offres à republier. AUCUN bump de date automatique (règle Google).
  | "formation-crons.offres-fraicheur"
  // N2 — fin d'annonce à `validThrough` : URL_UPDATED à Google, une fois par offre.
  // Éteint par défaut (`OFFRES_FIN_NOTIFIER_ENABLED`). Charge du job : `{ tick }` seul.
  | "formation-crons.offres-fin-annonce"
  | "formation-crons.rappels-entretien"
  // Lot 4 — les candidatures que plus personne ne fait avancer. Alerte SEULE :
  // aucun statut n'est changé, aucun e-mail ne part au candidat. Décider de
  // répondre reste un geste humain.
  | "formation-crons.candidatures-en-sommeil"
  // 2026-09-28 (Will) — liens vidéo des candidats vérifiés chaque lundi.
  | "formation-crons.liens-surveilles"
  // 2026-09-28 (Will) — réponse automatique « poste pourvu » aux candidats hors
  // vidéo restés sans réponse 7 jours. HORAIRE, plafonnée, coupable en console.
  | "formation-crons.reponse-poste-pourvu"
  // Lot L3 (2026-10-07) — relève, dans la boîte Zoho Mail, les réponses des
  // candidats emploi : visibles seules dans leur fiche. TOUTES LES 15 MINUTES.
  | "formation-crons.reponses-entrantes-candidatures"
  // Surveillance de la chaîne d'envoi (audit 2026-08-16) — HORAIRE.
  //
  // ⚠️ Ce passage n'est pas « formation », et il vit pourtant ici. C'est un
  // choix : `formation-crons` est le seul répartiteur de crons déjà branché sur
  // le moteur d'alertes, et la chaîne d'e-mails est précisément ce qui porte la
  // conformité de la formation. Créer une file dédiée pour un `count()` horaire
  // aurait ajouté une septième file à surveiller pour surveiller.
  | "formation-crons.email-sante"
  // Incidents de données (2026-10-11) — rappels Telegram du délai CNIL de 72 h.
  // ⚠️ Pas « formation » non plus : même raison que `email-sante`, ce
  // répartiteur horaire existe déjà, une file dédiée pour une requête à l'heure
  // en ferait une de plus à surveiller.
  | "formation-crons.incidents-rappels"
  // Cycle de vie du formateur sur une session (2026-09-03).
  | "formation-crons.missions-formateur"
  | "formation-crons.moteur-missions"
  | "formation-crons.formateur-convocation-j7"
  | "formation-crons.formateur-rappel-j1"
  // 🔴 Rappel de la VEILLE au STAGIAIRE (2026-09-05, ADR 0048 §4.3). À ne pas
  // confondre avec `formateur-rappel-j1` juste au-dessus : celui-ci s'adresse
  // aux participants, et il porte le lien de connexion.
  | "formation-crons.rappel-j1"
  // Lot OPCO A8 (2026-10-04) — envoi du dossier prêt à déposer à l'ENTREPRISE
  // et relances (dépôt fait ? réponse de l'OPCO ?). 08:30 Paris, jours ouvrés.
  | "formation-crons.suivi-entreprise-opco"
  // Chantier QNC, lot L03 (2026-10-16) — recueil du besoin : relance de l'entreprise
  // sans réponse (J+3, J+6 au plus) et retours rangés dans la session. 08:xx Paris,
  // jours ouvrés ; arrêté tant que `qualiopi.recueil.actif` n'est pas allumé.
  | "formation-crons.recueil-besoin"
  // Chantier formateurs indépendants (CAMP-3) — le passage HORAIRE des campagnes de
  // relance, de 8 h à 19 h à Paris. Livré éteint : registre vide, interrupteurs coupés.
  | "formation-crons.campagnes-formateurs"
  // Lot L12c (2026-10-11, ADR 0066 v2) — paiement par mission des formateurs
  // indépendants. QUOTIDIEN ; arrêté tant que `formateurs.passage_paiement` n'a
  // pas de date. Écrit des relevés « à valider », jamais validés seuls.
  | "formation-crons.paiement-mission"
  // Lot L2c (2026-10-11, ADR 0066) — référentiel des communes (formateurs
  // proches). QUOTIDIEN, mais ne télécharge qu'une fois par mois ; arrêté tant
  // que `formateurs.communes_geo_cron` n'est pas allumé.
  | "formation-crons.communes-geo"
  // Lot L14 (2026-10-11) — clôture des fins de collaboration avec préavis à leur date
  // d'effet. QUOTIDIEN ; arrêté tant que `formateurs.fin_collaboration` est coupé.
  | "formation-crons.fin-collaboration"
  // Lot L-INV (formateurs indépendants) — invitation automatique à l'échange (F1),
  // 15 à 20 min après la candidature, et clôture « sans suite » à J+30. Toutes les 5 min ;
  // arrêté tant que `formateurs.invitation_auto` ou `formateurs.suivi_echange` est coupé.
  | "formation-crons.invitations-formateurs"
  // Lot E, M5 — recontrôle périodique du registre des entreprises (formateurs actifs
  // dont le dernier contrôle a plus de 25 jours). QUOTIDIEN ; arrêté tant que
  // `formateurs.controle_registre_periodique` est coupé.
  | "formation-crons.controle-registre-periodique"
  // Qualiopi ind. 27 — le registre des sous-traitants tenu par l'outil (formateurs
  // indépendants au contrat-cadre signé ou actifs). QUOTIDIEN ; arrêté tant que
  // `formateurs.registre_sous_traitants` est coupé.
  | "formation-crons.registre-sous-traitants"
  // Espace client (ADR 0086, L8) — présence et satisfaction moyennes, publiées une fois par
  // session et par entreprise. QUOTIDIEN ; arrêté tant que l'espace est éteint ou que
  // `RESTITUTION_DEPUIS` est vide. Type NEUF, consommé par le seul worker.
  | "formation-crons.restitutions-client"
  // QNC L07 — test du lien de visio à J-1 (éteint tant que `qualiopi.moyens.actif` l'est)
  | "formation-crons.moyens-test-lien-j1"
  // 🔴 2026-09-12 — RATTRAPAGE DES AUTOFACTURES QUI NE SONT PAS PARTIES.
  //
  // L'émission se déclenche à la validation du relevé, en fail-soft : un PDF
  // qui ne se rend pas, une file d'envoi absente, et la pièce n'existe pas.
  // Comme plus personne n'attend de bouton, ce silence ne serait rattrapé par
  // RIEN. Ce cron est la seconde chance ; l'alerte `autofacture_a_emettre`
  // couvre le cas où il échoue lui aussi (donnée manquante sur la fiche).
  //
  // ⚠️ Ce passage ÉMET des pièces au nom de tiers et les leur envoie. Comme
  // `exemplaires-non-transmis`, il porte un PLAFOND par passage : une
  // dégénérescence doit rester bornée, et un afflux anormal doit se voir plutôt
  // que s'écouler.
  | "formation-crons.autofactures"
  // 🔴 2026-09-15 — la FACTURE d'une session réalisée, générée le LENDEMAIN de
  // sa fin, e-mail garé en « E-mails à valider » (jamais envoyé seul). Le corps
  // vit dans `financements/facture-auto-session.ts`.
  | "formation-crons.factures-lendemain";

export interface FormationCronJobData {
  type: FormationCronJobType;
  tick: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Helper interne : écriture d'une FormationTransition + update statut (cron)
// Réutilise writeSessionTransition du helper partagé (formations/transition-helper.ts).
// ─────────────────────────────────────────────────────────────────────────────

async function applyTransitionInTx(
  tx: Prisma.TransactionClient,
  input: {
    sessionId: string;
    from: TrainingSessionStatut;
    to: TrainingSessionStatut;
    trigger: string;
    /**
     * Durée réelle à figer, résolue AVANT la transaction (cf.
     * `resoudreDureeReelleACloture`). `null` = ne rien écrire.
     */
    dureeReelleHeures?: number | null;
  },
): Promise<void> {
  await writeSessionTransition(tx, {
    sessionId: input.sessionId,
    from: input.from,
    to: input.to,
    trigger: input.trigger,
    triggeredBy: "cron",
  });
  await tx.trainingSession.update({
    where: { id: input.sessionId },
    data: {
      statut: input.to,
      // Même règle que la clôture MANUELLE (`sessions.ts`) : la durée réelle se
      // fige au passage en « réalisée ». Écrite d'un seul côté, elle manquerait
      // à toutes les sessions clôturées par le cron J+24 h — c'est-à-dire la
      // majorité.
      ...(input.dureeReelleHeures != null ? { dureeReelleHeures: input.dureeReelleHeures } : {}),
    },
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Handlers
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 08:00 UTC — planifiee → en_cours quand dateDebut <= now.
 *
 * Scan toutes les sessions `planifiee` dont dateDebut est passée. Pour chacune,
 * applique la transition en_cours dans une transaction idempotente.
 * Fail-soft par session : une erreur sur une session ne bloque pas les autres.
 */
async function handleDateDebut(): Promise<void> {
  const now = new Date();

  // Scan uniquement les sessions planifiees dont dateDebut est dépassée.
  const candidates = await prisma.trainingSession.findMany({
    where: {
      statut: "planifiee",
      dateDebut: { lte: now },
    },
    select: { id: true, statut: true, dateDebut: true, dateFin: true },
  });

  // Utilise la fonction pure pour la décision (testable en isolation).
  const snapshots: SessionCronSnapshot[] = candidates.map((s) => ({
    id: s.id,
    statut: s.statut as TrainingSessionStatut,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
  }));
  const decisions = decideSessionTransitions(snapshots, now).filter((d) => d.to === "en_cours");

  let applied = 0;
  for (const decision of decisions) {
    try {
      // Garde financement : ne pas passer en_cours si des validations critiques existent.
      // Fail-soft : en cas d'erreur de lecture, on skippe (pas de transition silencieuse).
      let financementEntries: Awaited<ReturnType<typeof getFinancementValidations>> = [];
      try {
        financementEntries = await getFinancementValidations(decision.sessionId);
      } catch (fetchErr) {
        console.error(
          `[formation-crons] date-debut: impossible de vérifier le financement session ${decision.sessionId}, skip:`,
          fetchErr instanceof Error ? fetchErr.message : String(fetchErr),
        );
        continue;
      }
      const critiques = financementEntries.filter(
        (e) => e.result.ok === false && e.result.gravite === "critique",
      );
      if (critiques.length > 0) {
        const messages = critiques.map((e) => e.result.alerte ?? e.code).join(" | ");
        console.warn(
          `[formation-crons] date-debut: session ${decision.sessionId} maintenue planifiee — alerte(s) financement critique(s) : ${messages}`,
        );
        continue;
      }

      // assertSessionTransition lève si la machine d'états l'interdit.
      assertSessionTransition(decision.from, decision.to);

      await prisma.$transaction(async (tx) => {
        await applyTransitionInTx(tx, {
          sessionId: decision.sessionId,
          from: decision.from,
          to: decision.to,
          trigger: "cron.date_debut",
        });
      });
      applied++;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "P2002") {
        // @@unique [sessionId, toStatus, trigger] → déjà appliqué, idempotent ok.
        applied++;
        continue;
      }
      // Fail-soft : log et continue les autres sessions.
      console.error(
        `[formation-crons] date-debut: erreur session ${decision.sessionId}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] date-debut: ${applied}/${decisions.length} transition(s) planifiee→en_cours (${candidates.length} candidats scannés)`,
  );
}

/**
 * Daily 08:00 UTC — en_cours → realisee quand dateFin + 24h <= now (auto-clôture).
 *
 * Scan toutes les sessions `en_cours` dont dateFin + 24h est passée. Pour chacune,
 * applique la transition realisee dans une transaction idempotente.
 * Fail-soft par session.
 */
async function handleClotureAuto(): Promise<void> {
  const now = new Date();
  // Calcule le seuil : dateFin <= now - 24h
  const threshold = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const candidates = await prisma.trainingSession.findMany({
    where: {
      statut: "en_cours",
      dateFin: { lte: threshold },
    },
    select: { id: true, statut: true, dateDebut: true, dateFin: true },
  });

  const snapshots: SessionCronSnapshot[] = candidates.map((s) => ({
    id: s.id,
    statut: s.statut as TrainingSessionStatut,
    dateDebut: s.dateDebut,
    dateFin: s.dateFin,
  }));
  const decisions = decideSessionTransitions(snapshots, now).filter((d) => d.to === "realisee");

  let applied = 0;
  let skippedSansEmargement = 0;
  for (const decision of decisions) {
    try {
      assertSessionTransition(decision.from, decision.to);

      // Garde émargement (conformité ind.12 / R.6313-3) : ne JAMAIS clôturer
      // automatiquement une session « réalisée » sans aucune trace de présence.
      // Une session sans émargement reste `en_cours` et sera signalée par l'alerte
      // R03 pour traitement manuel — au lieu d'alimenter BPF/certificats/attestations
      // avec une session non prouvée. (Symétrie avec la garde manuelle sessions.ts.)
      // 🔴 `CONF-01` (2026-08-20) — la mesure était DUPLIQUÉE avec la clôture
      // manuelle (`actions/qualiopi/sessions.ts`), sous un commentaire disant
      // que « les deux DOIVENT rester alignées ». Elles ne peuvent plus
      // diverger : il n'y a qu'une mesure, dans `presence/trace-cloture.ts`,
      // et c'est là que vit la mise en garde sur le durcissement.
      //
      // Elle exclut désormais les `abandon` et `exclu` : renoncer n'est pas une
      // absence de preuve, c'est une sortie du dispositif.
      const trace = await mesurerTraceCloture(decision.sessionId);
      if (clotureSansAucuneTrace(trace)) {
        skippedSansEmargement++;
        continue;
      }

      // La session est cloturable — mais si des inscrits actifs n'ont AUCUNE
      // trace, il faut le dire. On ne bloque pas (arbitrage ecrit dans
      // `trace-cloture.ts` : le durcissement rendrait des sessions
      // definitivement non cloturables), on SIGNALE.
      signalerClotureIncomplete(decision.sessionId, trace);

      const dureeReelleHeures = await resoudreDureeReelleACloture(decision.sessionId);

      await prisma.$transaction(async (tx) => {
        await applyTransitionInTx(tx, {
          sessionId: decision.sessionId,
          from: decision.from,
          to: decision.to,
          trigger: "cron.cloture_auto_j24h",
          dureeReelleHeures,
        });
      });
      applied++;
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === "P2002") {
        applied++;
        continue;
      }
      console.error(
        `[formation-crons] cloture-auto: erreur session ${decision.sessionId}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] cloture-auto: ${applied}/${decisions.length} transition(s) en_cours→realisee (${candidates.length} candidats scannés, ${skippedSansEmargement} ignorée(s) sans émargement)`,
  );

  // Invalide le cache indicateurs pour chaque année touchée (best-effort, fail-soft).
  // Les sessions clôturées alimentent les indicateurs Qualiopi — le cache doit être
  // purgé pour que le prochain accès recalcule avec les données à jour.
  if (applied > 0) {
    const anneesTouches = new Set(
      decisions
        .filter((d) => d.to === "realisee")
        .map((d) => {
          const candidate = candidates.find((c) => c.id === d.sessionId);
          return candidate?.dateFin?.getFullYear() ?? null;
        })
        .filter((a): a is number => a !== null),
    );
    for (const annee of anneesTouches) {
      try {
        await invalidateIndicateursCache(annee);
      } catch {
        // fail-soft : invalidation cache non bloquante
      }
    }
  }
}

/**
 * Daily 09:00 — Génère les attestations automatiques pour les sessions `realisee`.
 *
 * Scan toutes les sessions `realisee` ayant des enrollments (tous statuts, exclus
 * et abandons compris — décision Will D2) dont l'attestation n'a pas encore été
 * générée (attestationGenereeAt: null) ET qui portent les PREUVES exigées : taux
 * de présence mesuré, trace d'assiduité vérifiable, évaluation finale OU délai
 * de grâce de R05 écoulé (décision Will D1 ; cf. `preuvesRequises` plus bas).
 * Pour chaque enrollment, délègue à `genererAttestationPourEnrollment` (AGENT A).
 * Fail-soft par enrollment : une erreur ne bloque pas les autres.
 * Idempotence garantie car `realisee` n'arrive qu'après dateFin + 24h (cloture-auto).
 */
async function handleAttestationsAuto(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] attestations-auto: stub DB, skip");
    return;
  }

  // Trouve tous les enrollments éligibles : session realisee, pas encore d'attestation.
  //
  // 🔴 GARDE (2026-08-03) — `evaluations: { some: { type: "finale" } }`
  //
  // Sans cette condition, ce cron émettait une attestation de fin de formation
  // pour TOUT inscrit d'une session `realisee`, évaluation des acquis ou non.
  // Constaté en production sur le premier dossier réel (AXI-ATT-2026-003) : le
  // document certifiait que la stagiaire « en a satisfait les exigences » et
  // affichait, deux lignes plus bas, « Compétences acquises : Évaluation des
  // acquis non réalisée ». Une attestation qui se contredit elle-même.
  //
  // La chronologie rendait le défaut systématique, pas accidentel :
  //   J+1 08:00 UTC  cloture-auto        → session `realisee`
  //   J+1 09:00 UTC  attestations-auto   → attestation émise
  //   J+2 07:00 UTC  alerte R05          → « évaluation manquante » : 22 h trop tard
  // L'organisme était donc prévenu APRÈS avoir délivré la pièce.
  //
  // L'attestation vaut preuve de l'indicateur 11 (atteinte des objectifs, non
  // graduable). L'émettre sans évaluation ne fait pas gagner un indicateur : ça
  // fabrique une pièce qui documente le manquement. On ne génère plus, et on
  // laisse l'alerte R05 faire son travail.
  //
  // 🔴 Décision Will D1 (2026-09-14, audit initial, X-documents-pdf-04) — la
  // garde devient une ATTENTE BORNÉE. La pièce est remise au stagiaire
  // à l'issue de la formation, évaluation ou non : passé le délai que R05 laisse
  // pour saisir l'évaluation, PLUS DEUX JOURS (`DELAI_EMISSION_SANS_EVALUATION_JOURS`,
  // dérivée du délai de R05 — 2e relecture A09 : sur la même borne, R05 à 07:00
  // ne laissait que deux heures avant ce cron de 09:00), la pièce part et
  // imprime « Évaluation des acquis non réalisée ».
  // Avant ce délai, on attend toujours : émettre préempterait une évaluation
  // saisie en retard.
  //
  // 🔴 Décision Will D2 (2026-09-14) — plus de filtre de statut : un stagiaire
  // exclu ou en abandon reçoit la pièce PARTIELLE de ses heures réellement
  // suivies (le service la force en partielle).
  const where = {
    session: { statut: "realisee" },
    attestationGenereeAt: null,
  } satisfies Prisma.EnrollmentWhereInput;

  const limiteGraceEvaluation = new Date(
    Date.now() - DELAI_EMISSION_SANS_EVALUATION_JOURS * 24 * 60 * 60 * 1000,
  );
  const evaluationOuDelaiEcoule = {
    OR: [
      { evaluations: { some: { type: "finale" } } },
      { session: { dateFin: { lte: limiteGraceEvaluation } } },
    ],
  } satisfies Prisma.EnrollmentWhereInput;

  // 🔴 2026-09-05 — LES PREUVES, ET NON PLUS LA SEULE ÉVALUATION.
  //
  // `attestation-service` refuse désormais d'émettre sans taux de présence
  // MESURÉ ni trace d'assiduité vérifiable — les mêmes exigences que le
  // certificat de réalisation, qui les portait seul jusqu'ici (l'attestation,
  // due au STAGIAIRE par L.6353-1, était moins gardée que la pièce du payeur).
  //
  // Le cron pré-filtre sur ces mêmes preuves plutôt que de laisser le service
  // lever : sans ce filtre, chaque passage compterait en ERREURS des dossiers
  // qui ne sont pas en panne, seulement incomplets — et le journal du matin
  // deviendrait illisible là où il doit être actionnable.
  //
  // ⚠️ Le cron ne passe JAMAIS `motifPreuvesManquantes` : la soupape est un acte
  // humain, écrit et porté au registre. Un automate qui se la donnerait à
  // lui-même ne serait qu'un contournement avec un nom rassurant.
  const preuvesRequises = {
    tauxPresencePct: { not: null },
    AND: [evaluationOuDelaiEcoule],
    OR: [
      { emargementSignatures: { some: { revokedAt: null } } },
      {
        presences: {
          some: {
            source: { in: ["import_zoom", "import_teams", "import_meet"] },
            importId: { not: null },
          },
        },
      },
    ],
  } satisfies Prisma.EnrollmentWhereInput;

  const enrollmentsEligibles = await prisma.enrollment.findMany({
    where: { ...where, ...preuvesRequises },
    select: { id: true, attestationDocumentId: true, session: { select: { id: true } } },
  });

  // 🔴 ADR 0060 — ce cron ne fait que des PREMIÈRES émissions
  // (`attestationGenereeAt: null`). Une inscription qui désigne déjà une pièce
  // (`attestationDocumentId`) serait une RÉGÉNÉRATION : jamais sur un dossier
  // clos. La première émission, elle, reste due au stagiaire (L.6353-1).
  const sessionsARegenerer = [
    ...new Set(
      enrollmentsEligibles
        .filter((e) => (e.attestationDocumentId ?? null) !== null)
        .map((e) => e.session.id),
    ),
  ];
  const etatsVerrou = await chargerEtatsVerrou(sessionsARegenerer);
  const enrollments = enrollmentsEligibles.filter(
    (e) =>
      (e.attestationDocumentId ?? null) === null ||
      !(() => {
        const etat = etatsVerrou.get(e.session.id)?.etat;
        return etat !== undefined && dossierFige(etat);
      })(),
  );

  // Comptés séparément pour que le log dise « 3 en attente d'évaluation » plutôt
  // que de rester silencieux sur ce qu'il a délibérément sauté. Seuls ceux
  // encore DANS le délai de grâce attendent : passé ce délai, ils sont émis.
  const enAttenteEvaluation = await prisma.enrollment.count({
    where: {
      ...where,
      session: { statut: "realisee", dateFin: { gt: limiteGraceEvaluation } },
      evaluations: { none: { type: "finale" } },
    },
  });

  // Éligibles côté évaluation MAIS sans preuve d'assiduité. DÉRIVÉ par
  // soustraction d'un sous-ensemble à son sur-ensemble (`preuvesRequises`
  // contient déjà `evaluationOuDelaiEcoule`), et non par une troisième requête
  // qui divergerait de `preuvesRequises` le jour où l'une des deux bougerait.
  const eligiblesEvaluation = await prisma.enrollment.count({
    where: { ...where, AND: [evaluationOuDelaiEcoule] },
  });
  const sansPreuvePresence = eligiblesEvaluation - enrollmentsEligibles.length;

  let ok = 0;
  let ko = 0;

  // 🔴 2026-08-26 — LE RETOUR EST LU. Il était JETÉ, et `ok++` s'incrémentait
  // quoi qu'il arrive.
  //
  // `genererAttestationPourEnrollment` rend `{ resultat, documentId }`, et
  // `resultat` vaut `"aucune"` quand aucune pièce n'est produite (à l'époque :
  // présence sous 60 %). Depuis l'audit initial 2026-09-14 — présence faible,
  // exclus et abandons reçoivent tous une pièce —, le cron ne le reçoit plus
  // que lorsqu'une génération concurrente tient déjà l'inscription (claim
  // perdu). Ne rien produire y est le BON comportement. Mais le
  // journal annonçait quand même « 1 générées » — mesuré en dev le 2026-08-26,
  // le cron déclarait une attestation produite alors que ZÉRO ligne
  // `DocumentGenere` avait été écrite.
  //
  // Les DONNÉES étaient saines : aucune attestation fausse n'a jamais été
  // émise. C'est le COMPTE RENDU qui mentait — et c'est cette ligne-là qu'un
  // humain lit le matin pour croire la chaîne en ordre. Sur une pièce
  // d'indicateur 11, un journal qui surdéclare est un faux témoignage de
  // conformité.
  //
  // ⚠️ Même famille que `D5-1-C2` (convocation-j5, 2026-08-21) et que les six
  // fonctions d'envoi alignées le 2026-08-20. Ici, le membre oublié.
  let sansPiece = 0;
  // 🔴 2e relecture A09 — 0 minute suivie : le service refuse l'émission
  // automatique (une pièce certifiait un suivi qui n'a pas eu lieu). Compté à
  // part ; l'alerte `attestation_non_emise_automatiquement` porte chaque cas.
  let zeroHeure = 0;

  for (const enrollment of enrollments) {
    try {
      const { resultat, raison } = await genererAttestationPourEnrollment(enrollment.id, {
        automatique: true,
      });
      if (raison === "zero_heure_suivie") zeroHeure++;
      else if (resultat === "aucune") sansPiece++;
      else ok++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] attestations-auto: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // Lot 8B — le certificat de réalisation, créé par le MÊME service que le clic de la
  // console (gardes comprises), éteint par défaut ; jamais envoyé. Fail-soft : un échec
  // ici ne défait aucune attestation.
  // Import différé : la chaîne de production des pièces (rendu PDF) ne se charge que
  // pour ce passage, comme dans `trainer-remuneration.ts`.
  try {
    const { emettreCertificatsFinDeFormation } =
      await import("@/server/qualiopi/documents/certificat-auto");
    const c = await emettreCertificatsFinDeFormation(new Date());
    if (c.etat !== "coupe") {
      console.log(
        `[formation-crons] certificats-auto (${c.etat}) : ${c.crees} créés, ${c.refuses} refusés ` +
          `par la garde (alerte levée), ${c.dejaPresents} déjà présents, ${c.erreurs} erreurs`,
      );
    }
  } catch (err) {
    console.error(
      "[formation-crons] certificats-auto: erreur",
      err instanceof Error ? err.message : String(err),
    );
  }

  console.log(
    `[formation-crons] attestations-auto: ${ok} générées, ${sansPiece} sans pièce ` +
      `(génération concurrente déjà en cours), ${zeroHeure} à 0 h suivie ` +
      `(non émises, alerte levée), ${ko} erreurs ` +
      `(${enrollments.length} candidats scannés, ${enAttenteEvaluation} en attente d'évaluation finale ` +
      `sous ${DELAI_EMISSION_SANS_EVALUATION_JOURS} j, ` +
      `${sansPreuvePresence} sans taux mesuré ni trace d'assiduité)`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// T15 — Handlers emails lifecycle (rappel J-7, satisfaction J+1, suivi J+30)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 08:00 UTC — Sessions `planifiee` dont dateDebut = now + 7j (fenêtre ±12h).
 *
 * Scan les sessions planifiées dont dateDebut est dans [now+6j12h, now+7j12h].
 * Pour chacune, appelle envoyerRappelJ7(sessionId) qui enqueue un email par
 * enrollment inscrit. Fail-soft par session.
 */
async function handleRappelJ7(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] rappel-j7: stub DB, skip");
    return;
  }

  const now = new Date();
  // 🔴 PLUS DE FENÊTRE BASSE (2026-08-24) — MÊME DÉFAUT QUE LA CONVOCATION,
  // MÊME CORRECTIF.
  //
  // L'ancienne sélection était `dateDebut ∈ [J-7,5 ; J-6,5]` au passage quotidien
  // de 08:00 UTC. Trois conséquences :
  //
  //   1. une session créée moins de 7,5 jours avant son début n'entrait JAMAIS
  //      dans la fenêtre — et c'est le cas ordinaire, pas le cas limite : la
  //      session du 31/07 a été créée le 31/07 pour un début le même jour,
  //      celle du 16/08 la veille ;
  //   2. un worker arrêté pendant le créneau perdait l'occurrence, sans retour ;
  //   3. rien ne permettait de savoir combien de rappels manquaient.
  //
  // Le plafond haut demeure : on ne rappelle pas trois mois à l'avance, le
  // message porte les informations logistiques finales. Ce qui disparaît, c'est
  // le plancher — le cron RATTRAPE chaque jour, tant que la session n'a pas
  // commencé.
  const plafond = new Date(now.getTime() + PLAFOND_RAPPEL_J7_MS);
  // 🔴 S5 (2026-08-26) — LE RAPPEL NE PART JAMAIS LE MÊME MATIN QUE LA
  // CONVOCATION. Défaut mesuré (AN-S6) : une session créée moins de 5,5 j du
  // début recevait la convocation (cron HORAIRE, rattrapant) puis le rappel
  // J-7 au passage de 08:00 — deux messages quasi identiques dans la même
  // matinée, les drapeaux `convocationEnvoyeeAt` et `rappelJ7EnvoyeAt`
  // n'étant jamais croisés. Le rappel exige désormais que la convocation soit
  // PARTIE depuis au moins 24 h pour chaque inscrit actif.
  //
  // 🔴 2026-09-15 — ces conditions vivent dans `rappelJ7EnvoyableA`, que la
  // règle `rappel_j7_non_envoye` rejoue : une alerte ne réclame plus un rappel
  // qu'aucun passage de ce cron ne pouvait envoyer.

  const sessions = await prisma.trainingSession.findMany({
    where: {
      statut: "planifiee",
      // L'ÉTAT, pas la date : tant que la colonne est nulle, la session reste
      // candidate. `envoyerRappelJ7` ne l'écrit qu'après avoir remis à la file
      // le message de CHAQUE inscrit.
      rappelJ7EnvoyeAt: null,
      // Pas encore commencée : rappeler après coup n'informe plus personne.
      // Ce cas relève d'un écart à consigner — c'est l'objet du relevé ci-dessous.
      dateDebut: { gt: now, lte: plafond },
    },
    // Les convocations des inscrits ACTIFS, pour décider en mémoire : la
    // condition « tous convoqués depuis ≥ 24 h » s'exprime mal en un seul
    // `where` Prisma lisible, et le volume (quelques sessions planifiées sous
    // J+7,5) rend le filtre applicatif gratuit — et testable à sec.
    select: {
      id: true,
      dateDebut: true,
      enrollments: {
        where: { ...inscriptionsActives() },
        select: { convocationEnvoyeeAt: true },
      },
    },
  });

  // La session saute son tour tant qu'UN inscrit actif n'a pas sa convocation
  // partie depuis 24 h — jamais convoqué compris : le cron de convocation est
  // horaire, il passera avant le prochain tour du rappel, et rappeler avant
  // d'avoir convoqué inverserait les deux pièces. Le rattrapage par état
  // (`rappelJ7EnvoyeAt: null`) représentera la session au passage suivant.
  const candidates = sessions.filter((s) =>
    rappelJ7EnvoyableA(now, { dateDebut: s.dateDebut, inscrits: s.enrollments }),
  );

  // 🔑 CE QUE LE COMPTE À REBOURS RENDAIT INVISIBLE : les sessions qui ont
  // DÉMARRÉ sans que personne n'ait été rappelé. Sans cette ligne, le journal
  // dirait « 3 sessions traitées » sans jamais mentionner les cinq qui sont
  // passées à travers. Un chiffre qui ne compte que ses succès ne mesure rien.
  // 🔴 2026-08-24, cahier D5 — la MESURE est partagée avec la règle d'alerte
  // `rappel_j7_non_envoye`. Elle vivait ici seule, et son résultat n'allait
  // qu'au journal ; la règle en avait besoin. Écrire une seconde requête
  // jumelle aurait recréé la divergence que ce dépôt paie sans arrêt — c'est
  // exactement ce que `CONF-01` a fermé sur la trace de clôture.
  //
  // Le journal garde sa ligne : il sert au diagnostic d'un passage de cron,
  // l'alerte sert à la personne qui doit consigner l'écart. Les deux lisent la
  // même chose.
  const manquees = (await sessionsSansRappelJ7(now)).length;
  if (manquees > 0) {
    console.error(
      `[formation-crons] rappel-j7: ÉCART — ${manquees} session(s) des 30 derniers ` +
        "jours ont commencé sans qu'aucun rappel n'ait été envoyé (aucune trace " +
        "`rappelJ7EnvoyeAt`). Le rappel n'est plus envoyable pour elles.",
    );
  }

  let ok = 0;
  let ko = 0;

  for (const session of candidates) {
    try {
      // 🔴 `D5-1-C1` — le compteur ne compte plus un envoi qui n'est pas parti.
      // Ce cron n'écrit aucune trace en base (c'est le constat `D5-1-C2`, à
      // traiter à part) : le journal est donc le SEUL endroit où l'échec peut
      // se voir. Un « 12 rappels envoyés » qui en compte 3 réellement partis
      // ferme la seule fenêtre qui restait.
      if (await envoyerRappelJ7(session.id)) {
        ok++;
      } else {
        ko++;
      }
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] rappel-j7: erreur session ${session.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] rappel-j7: ${ok} sessions traitées, ${ko} erreurs ` +
      `(${sessions.length} candidats scannés, ${sessions.length - candidates.length} en attente ` +
      `des 24 h post-convocation)`,
  );
}

/**
 * Daily 08:00 UTC — Sessions `realisee` dont dateFin = yesterday (fenêtre J+1).
 *
 * Scan les sessions realisées dont dateFin est dans [now-36h, now-12h].
 * Pour chaque enrollment présent/planifié, enqueue satisfaction J+1.
 * Fail-soft par enrollment.
 */
async function handleSatisfactionJ1(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] satisfaction-j1: stub DB, skip");
    return;
  }

  // 🔴 RATTRAPAGE (2026-08-03) — la fenêtre de 24 h laissait tomber définitivement
  //
  // L'ancienne sélection était `dateFin ∈ [now-36h, now-12h]` ET `statut = realisee`.
  // Les DEUX conditions devaient être vraies le même matin, au passage de 08:00 UTC.
  // Une session clôturée avec un jour de retard sortait de la fenêtre et **ne
  // recevait jamais son questionnaire** : pas de seconde chance, pas d'alerte.
  //
  // Constaté sur le premier dossier réel (INVEST SUN, session du 31/07) :
  //   01/08 08:00 → dans la fenêtre, session pas encore `realisee` → sauté
  //   02/08 08:00 → session `realisee`, fenêtre dépassée           → sauté
  // Résultat : 0 appréciation recueillie, indicateurs 8 et 30 vides sur la seule
  // action réalisée de l'organisme.
  //
  // On sélectionne désormais sur **l'absence d'envoi**, pas sur une tranche de
  // temps : tout inscrit d'une session réalisée depuis au moins 12 h dont le
  // questionnaire de satisfaction à chaud n'a pas encore été envoyé. Le critère
  // devient l'état réel du dossier, pas l'heure à laquelle le cron passe.
  //
  // Le `envoyeAt: null` rend l'opération idempotente : une fois parti, l'email ne
  // repart pas au scan suivant. Le plancher de 12 h évite d'écrire au stagiaire
  // le soir même de la formation.
  //
  // Borne de 90 jours : au-delà, relancer sur une session ancienne n'a plus de
  // sens et exhumerait des dossiers clos à la première mise en service.
  const now = new Date();
  const planchier = new Date(now.getTime() - 12 * 60 * 60 * 1000);
  const plafond = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  const enrollments = await prisma.enrollment.findMany({
    where: {
      statut: { in: ["planifiee", "presente"] },
      session: {
        statut: "realisee",
        dateFin: { gte: plafond, lte: planchier },
      },
      questionnaires: {
        some: { type: "satisfaction_chaud", envoyeAt: null, reponduAt: null },
      },
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;

  for (const enrollment of enrollments) {
    try {
      // 🔴 `D5-1-C1` (2026-08-20) — la trace n'est posée QUE si l'envoi est
      // réellement parti. `enqueueEmail` ne lève pas quand la file est absente
      // ou qu'une règle gare le message en corbeille : elle rend « non envoyé ».
      // Poser `envoyeAt` malgré tout écartait DÉFINITIVEMENT le destinataire du
      // rattrapage — la reconstitution littérale de l'incident « aucune
      // convocation jamais envoyée ».
      if (!(await envoyerSatisfactionJ1(enrollment.id))) {
        ko++;
        continue;
      }
      // Marque l'envoi : c'est ce qui rend le rattrapage idempotent, et ce qui
      // permet à la console de distinguer « jamais envoyé » de « sans réponse ».
      await prisma.questionnaire.updateMany({
        where: { enrollmentId: enrollment.id, type: "satisfaction_chaud", envoyeAt: null },
        data: { envoyeAt: new Date() },
      });
      ok++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] satisfaction-j1: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] satisfaction-j1: ${ok} emails enqueués, ${ko} erreurs ` +
      `(${enrollments.length} candidats en attente d'envoi — rattrapage sans fenêtre)`,
  );
}

/**
 * Daily 08:00 UTC — Sessions `realisee` dont dateFin = 30 jours ago (fenêtre J+30).
 *
 * Scan les sessions realisées dont dateFin est dans [now-30j-12h, now-30j+12h].
 * Pour chaque enrollment présent/planifié, enqueue suivi J+30.
 * Fail-soft par enrollment.
 */
async function handleSuiviJ30(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] suivi-j30: stub DB, skip");
    return;
  }

  // 🔴 RATTRAPAGE (2026-08-03) — même défaut que `satisfaction-j1`, même remède.
  //
  // La fenêtre `dateFin ∈ [J-30±12h]` ne laissait qu'une seule chance : un cron
  // qui ne passe pas ce matin-là, ou une session clôturée tardivement, et le
  // suivi à froid ne partait jamais. C'est la SECONDE des deux sources
  // d'appréciation qu'exige l'indicateur 30 — la perdre coûte l'indicateur.
  //
  // On sélectionne sur l'absence d'envoi, avec un plancher de 30 jours (le suivi
  // à froid n'a de sens qu'après un délai de mise en pratique) et un plafond de
  // 180 jours (au-delà, on n'exhume pas un dossier clos).
  const now = new Date();
  const planchier = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const plafond = new Date(now.getTime() - 180 * 24 * 60 * 60 * 1000);

  const enrollments = await prisma.enrollment.findMany({
    where: {
      statut: { in: ["planifiee", "presente"] },
      session: {
        statut: "realisee",
        dateFin: { gte: plafond, lte: planchier },
      },
      questionnaires: {
        some: { type: "satisfaction_froid", envoyeAt: null, reponduAt: null },
      },
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;

  for (const enrollment of enrollments) {
    try {
      // 🔴 `D5-1-C1` (2026-08-20) — la trace n'est posée QUE si l'envoi est
      // réellement parti. `enqueueEmail` ne lève pas quand la file est absente
      // ou qu'une règle gare le message en corbeille : elle rend « non envoyé ».
      // Poser `envoyeAt` malgré tout écartait DÉFINITIVEMENT le destinataire du
      // rattrapage — la reconstitution littérale de l'incident « aucune
      // convocation jamais envoyée ».
      if (!(await envoyerSuiviJ30(enrollment.id))) {
        ko++;
        continue;
      }
      await prisma.questionnaire.updateMany({
        where: { enrollmentId: enrollment.id, type: "satisfaction_froid", envoyeAt: null },
        data: { envoyeAt: new Date() },
      });
      ok++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] suivi-j30: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] suivi-j30: ${ok} emails enqueués, ${ko} erreurs (${enrollments.length} candidats scannés)`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// T15 AGENT A — Handler alertes système (synchronisation cron 07:00)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 07:00 UTC — Synchronise les alertes système (évalue toutes les règles,
 * crée les nouvelles, résout automatiquement celles dont la condition a disparu).
 *
 * Fail-soft : toute erreur est loggée mais n'interrompt pas le cron.
 * Stub-aware : synchroniserAlertes retourne {0,0} si DATABASE_URL = stub.invalid.
 */
async function handleAlertes(): Promise<void> {
  try {
    const { crees, resolues } = await synchroniserAlertes();

    // Lot 14 (T3b) — notification GROUPÉE, par guichet.
    //
    // 🔴 Avant : une boucle qui appelait `notifierAlerteInterne` par alerte,
    // vers une adresse unique. À 400 alertes ouvertes c'était 400 e-mails dans
    // la même boîte — et une boîte qu'on n'ouvre plus ne garde rien. Désormais
    // un message par (guichet, code), au destinataire dérivé de l'acte.
    // Le périmètre notifié est INCHANGÉ (critiques + déblocages du parcours
    // vente) : ce lot change le routage et le groupage, pas le seuil.
    const envoi = await notifierAlertesGroupees();

    console.log(
      `[formation-crons] alertes: ${crees} créées, ${resolues} résolues, ` +
        `${envoi.messages} message(s) pour ${envoi.alertes} alerte(s)` +
        (envoi.sansGuichet > 0 ? `, ${envoi.sansGuichet} SANS GUICHET` : ""),
    );
    // Un repli n'est jamais tu : le guichet nominal n'a pas été servi, et
    // quelqu'un doit pouvoir l'apprendre autrement qu'en comparant des boîtes.
    for (const repli of envoi.replis) {
      console.warn(`[formation-crons] alertes: repli — ${repli}`);
    }
  } catch (err) {
    console.error(
      "[formation-crons] alertes: erreur synchronisation:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// T17 CLUSTER 3 — Convocation réglementaire J-5 (off.9)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 08:00 UTC — Sessions `planifiee` dont dateDebut = J-5 (fenêtre ±12h).
 *
 * Scan les sessions planifiées dont dateDebut est dans [now+4j12h, now+5j12h].
 * Pour chaque enrollment actif (statut planifiee ou presente), envoie la
 * convocation réglementaire via envoyerConvocation(enrollmentId).
 * Idempotent : jobId BullMQ = `qualiopi-convocation-{enrollmentId}` (déjà géré
 * par envoyerConvocation — un second envoi est ignoré si le premier est pending).
 * Fail-soft par enrollment : une erreur ne bloque pas les autres stagiaires.
 *
 * Distinction J-7 vs J-5 :
 *   - J-7 (handleRappelJ7) : rappel/information avant la session.
 *   - J-5 (handleConvocationJ5) : convocation réglementaire obligatoire (off.9).
 */
async function handleConvocationJ5(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] convocation-j5: stub DB, skip");
    return;
  }

  const now = new Date();
  // 🔴 PLUS DE FENÊTRE BASSE (2026-08-15). L'ancienne sélection ne retenait que
  // les sessions dont `dateDebut` tombait dans [J-5,5 ; J-4,5] au passage de
  // 08:00 UTC. Vérifié en base de production : sur tout l'historique, AUCUNE
  // convocation n'était jamais partie — et la cause n'était pas le cron, qui
  // tourne bien, mais cette fenêtre. Aucune session réelle n'a jamais existé
  // cinq jours avant son début : celle du 31/07 a été créée le 31/07 à 14h51
  // pour un début à 07h00, celle du 16/08 la veille. Une session créée À
  // L'INTÉRIEUR de sa propre fenêtre n'y entre jamais, et rien ne la rattrapait.
  //
  // Le plafond haut demeure : on ne convoque pas trois mois à l'avance, la
  // convocation porte les informations logistiques finales. Ce qui disparaît,
  // c'est le plancher — donc le cron RATTRAPE, chaque jour, tant que la session
  // n'a pas commencé.
  const plafond = new Date(now.getTime() + 5.5 * 24 * 60 * 60 * 1000);

  const enrollments = await prisma.enrollment.findMany({
    where: {
      statut: { in: ["planifiee", "presente"] },
      // L'ÉTAT, pas la date : tant que la colonne est nulle, l'inscription
      // reste candidate. Une exécution manquée (déploiement, coupure Redis)
      // cesse d'être définitive.
      convocationEnvoyeeAt: null,
      session: {
        statut: "planifiee",
        // Pas encore commencée : convoquer après coup fabriquerait une pièce
        // fausse. Ce cas relève d'un écart à consigner, pas d'un envoi.
        dateDebut: { gt: now, lte: plafond },
      },
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;

  for (const enrollment of enrollments) {
    try {
      // 🔴 `D5-1-C2` (2026-08-21) — la valeur de retour était JETÉE, et `ok++`
      // s'incrémentait quoi qu'il arrive. Les DONNÉES étaient saines (la trace
      // `convocationEnvoyeeAt` s'écrit dans la fonction, et seulement en cas de
      // succès : l'inscription restait candidate au rattrapage). Mais le
      // journal annonçait « N convocation(s) envoyée(s) » en comptant celles
      // qui n'étaient pas parties.
      //
      // ⚠️ C'est le dernier membre non aligné de la famille corrigée le
      // 2026-08-20 : six fonctions d'envoi rendent un booléen et leurs six
      // appels le lisent. Celle-ci rendait `void` parce que sa trace était déjà
      // juste — mais son APPELANT ne pouvait toujours pas distinguer un envoi
      // d'un échec, et c'est ce qu'un opérateur lit le matin.
      if (await envoyerConvocation(enrollment.id)) {
        ok++;
      } else {
        ko++;
      }
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] convocation-j5: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // L5f (b) — les copies à l'entreprise, groupées, APRÈS toutes les convocations :
  // leur échec n'en empêche aucune de partir.
  try {
    await preparerCopiesConvocationEntreprise(now);
  } catch (err) {
    console.error(
      "[formation-crons] convocation-j5: copies entreprise non préparées :",
      err instanceof Error ? err.name : "erreur",
    );
  }

  // ⚠️ Ce que le cron ne peut PAS rattraper, il le DIT. Une session déjà
  // commencée sans convocation est un écart d'indicateur 9 : il se consigne, il
  // ne se répare pas par un envoi antidaté.
  const manquees = await prisma.enrollment.count({
    where: {
      statut: { in: ["planifiee", "presente"] },
      convocationEnvoyeeAt: null,
      session: { dateDebut: { lte: now }, statut: { in: ["planifiee", "en_cours", "realisee"] } },
    },
  });
  if (manquees > 0) {
    console.error(
      `[formation-crons] convocation-j5: ${manquees} inscription(s) dont la session a DÉMARRÉ sans convocation — ` +
        `écart ind. 9 à consigner, aucun envoi rétroactif ne le répare`,
    );
  }

  console.log(
    `[formation-crons] convocation-j5: ${ok} convocation(s) envoyée(s), ${ko} erreur(s) ` +
      `(${enrollments.length} inscription(s) candidate(s), ${manquees} déjà démarrée(s) sans convocation)`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Positionnement — recueil et relances AVANT l'entrée en formation (ind. 8)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie les positionnements jamais partis, relance ceux restés sans réponse.
 *
 * 🔴 Le défaut : le positionnement partait UNE fois, à la conclusion de la
 * pièce contractuelle, et plus rien ensuite. Un stagiaire silencieux n'était
 * jamais relancé, et le jour de la formation arrivait sans que le besoin ait
 * été recueilli. Devant un auditeur, une non-réponse du stagiaire n'est pas une
 * faute de l'organisme — l'absence de tentative tracée, si.
 *
 * ⚠️ Aucune fenêtre basse, exactement comme la convocation : le critère est
 * l'ÉTAT du questionnaire, pas la distance à une date. Une exécution manquée
 * cesse d'être définitive. La décision vit dans `relance-positionnement.ts`.
 */
async function handlePositionnement(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] positionnement: stub DB, skip");
    return;
  }

  const now = new Date();
  const plafond = new Date(now.getTime() + (HORIZON_JOURS + 0.5) * 24 * 60 * 60 * 1000);

  const candidats = await prisma.questionnaire.findMany({
    where: {
      type: "positionnement",
      // L'ÉTAT : tant que personne n'a répondu, le questionnaire reste candidat.
      reponduAt: null,
      enrollment: {
        statut: { in: ["planifiee", "presente"] },
        session: {
          statut: "planifiee",
          // Pas encore commencée. Un positionnement recueilli après le début ne
          // mesure plus le besoin d'entrée : la pièce serait datée et FAUSSE.
          dateDebut: { gt: now, lte: plafond },
        },
      },
    },
    select: {
      id: true,
      envoyeAt: true,
      reponduAt: true,
      relanceCount: true,
      derniereRelanceAt: true,
      enrollment: { select: { session: { select: { dateDebut: true } } } },
    },
  });

  // ── Chantier QNC, L04 (`qualiopi.positionnement.actif`) ─────────────────
  // Le positionnement ne part qu'une fois la convention signée. Éteint :
  // ensemble vide, rien ne change.
  const retenusSansConvention = await positionnementsRetenusFauteDeConvention(
    candidats.map((q) => q.id),
  );

  let envoyes = 0;
  let relances = 0;
  let ko = 0;

  for (const q of candidats) {
    if (retenusSansConvention.has(q.id)) continue;
    const geste = gestePositionnement({
      envoyeAt: q.envoyeAt,
      reponduAt: q.reponduAt,
      relanceCount: q.relanceCount,
      derniereRelanceAt: q.derniereRelanceAt,
      dateDebut: q.enrollment.session.dateDebut,
      maintenant: now,
    });
    if (geste === "rien") continue;

    try {
      // 🔴 `D5-1-C1` (2026-08-20) — la trace n'est posée QUE si l'envoi est
      // réellement parti. `enqueueEmail` ne lève pas quand la file est absente
      // ou qu'une règle gare le message en corbeille : elle rend « non envoyé ».
      // Poser `envoyeAt` malgré tout écartait DÉFINITIVEMENT le destinataire du
      // rattrapage — la reconstitution littérale de l'incident « aucune
      // convocation jamais envoyée ».
      if (!(await envoyerPositionnement(q.id))) {
        ko++;
        continue;
      }
      if (geste === "relancer") {
        // 🔴 La trace de la relance EST la preuve. Sans elle, on ne saurait ni
        // combien de fois on a tenté, ni quand — et le plafond ne tiendrait pas.
        await prisma.questionnaire.update({
          where: { id: q.id },
          data: { relanceCount: { increment: 1 }, derniereRelanceAt: now },
          // ADR 0060 — `select` explicite : tolère l'heure qui précède la
          // migration de `questionnaires.origine_reponse`.
          select: { id: true },
        });
        relances++;
      } else {
        // 🔴 SANS CETTE ÉCRITURE, le cron renvoyait le MÊME e-mail chaque matin.
        //
        // `gestePositionnement` décide sur l'ÉTAT : tant que `envoyeAt` est nul,
        // il rend « envoyer ». La branche ne posait rien — donc, sur l'horizon de
        // 15 jours, jusqu'à quinze e-mails identiques au stagiaire, et la branche
        // « relancer » jamais atteinte : le plafond de 2 ne bornait rien.
        //
        // Posée APRÈS l'enqueue, comme convocation / satisfaction-j1 : marquer
        // avant ferait mentir la colonne si la file est indisponible, et le
        // rattrapage ne reviendrait jamais. Le `envoyeAt: null` du `where` ferme
        // la course entre deux passages concurrents.
        //
        // `updateMany` et non `update`, comme satisfaction-j1 (l. ~547) et
        // enquete-entreprise-j30 : à zéro ligne touchée — un autre passage a
        // déjà marqué — `update` lèverait P2025, que le `catch` compterait en
        // `ko` et journaliserait comme une erreur, ALORS QUE L'E-MAIL EST PARTI.
        // Le compteur mentirait sur un envoi réussi. `updateMany` est muet.
        await prisma.questionnaire.updateMany({
          where: { id: q.id, envoyeAt: null },
          data: { envoyeAt: now },
        });
        envoyes++;
      }
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] positionnement: erreur questionnaire ${q.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // ⚠️ Ce que le cron ne peut PAS rattraper, il le DIT — même règle que la
  // convocation. Une session démarrée sans positionnement recueilli est un
  // écart d'indicateur 8 : il se consigne, il ne se répare pas par un envoi.
  const manques = await prisma.questionnaire.count({
    where: {
      type: "positionnement",
      reponduAt: null,
      enrollment: {
        statut: { in: ["planifiee", "presente"] },
        session: { dateDebut: { lte: now }, statut: { in: ["planifiee", "en_cours", "realisee"] } },
      },
    },
  });
  if (manques > 0) {
    console.error(
      `[formation-crons] positionnement: ${manques} inscription(s) dont la session a DÉMARRÉ sans ` +
        `positionnement recueilli — écart ind. 8 à consigner, aucun envoi rétroactif ne le répare`,
    );
  }

  console.log(
    `[formation-crons] positionnement: ${envoyes} envoi(s), ${relances} relance(s), ${ko} erreur(s) ` +
      `(${candidats.length} candidat(s), ${retenusSansConvention.size} retenu(s) faute de convention ` +
      `signée, ${manques} session(s) démarrée(s) sans réponse)`,
  );

  // ── Chantier QNC, L04 — temps 2, derrière leurs interrupteurs ───────────
  // Chacun isolé : l'échec de l'un ne prive pas l'autre de son passage.
  try {
    const l = await passerDemandesListeStagiaires(now);
    console.log(
      `[formation-crons] liste-stagiaires: ${l.demandes} demande(s), ${l.relances} relance(s), ` +
        `${l.ko} erreur(s) (${l.candidates} session(s) candidate(s))`,
    );
  } catch (err) {
    console.error(
      "[formation-crons] liste-stagiaires: passage en échec :",
      err instanceof Error ? err.message : String(err),
    );
  }
  try {
    const r = await passerRemisesAdaptation(now);
    console.log(
      `[formation-crons] adaptation: ${r.formateur} fiche(s) au formateur, ${r.stagiaire} ` +
        `récapitulatif(s) au stagiaire, ${r.ko} erreur(s)`,
    );
  } catch (err) {
    console.error(
      "[formation-crons] adaptation: passage en échec :",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Hub facturation Phase 3 — factures en retard (STATUT SEULEMENT)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Marque `en_retard` les factures CRM ouvertes dont l'échéance est dépassée, et
 * RÉPARE au passage celles qui n'ont pas d'échéance du tout.
 *
 * AUCUN email : la détection alimente l'écran Hub et (Phase 4) les relances
 * PROPOSÉES — l'envoi reste un clic admin. Les délais différenciés
 * entreprise/financeur sont encodés dans `echeanceAt` au moment de l'émission
 * (delai_paiement_jours vs delai_paiement_financeur_jours). Idempotent
 * (updateMany conditionné au statut, une proposition par facture+palier).
 *
 * ── 🔴 Réparation automatique de l'échéance manquante ─────────────────────────
 *
 * Le filtre `echeanceAt: { lt: now }` n'a JAMAIS ramené les lignes à échéance
 * nulle (aucune comparaison SQL n'est vraie pour NULL), et la boucle refermait
 * le trou d'un `if (f.echeanceAt === null) continue;`. Une facture émise sans
 * échéance était donc structurellement INVISIBLE du recouvrement : jamais
 * `en_retard`, jamais relancée, jamais alertée — et le défaut se rouvre à chaque
 * chemin de création qui oublie la colonne.
 *
 * Un script de rattrapage manuel ne suffit pas : il faudrait le relancer après
 * chaque oubli. La réparation est donc faite ICI, à chaque passage quotidien :
 * échéance = `emiseAt` (repli `createdAt`) + délai du client (repli 30 j), via
 * la même fonction pure que les émetteurs (`calculerEcheanceFacture`).
 *
 * Garde-fous, tous délibérés :
 *  - hors avoirs (`avoirDeId`) et hors reprises d'historique (`estImportee`) —
 *    on ne fabrique pas de date sur des données venues d'un système tiers ;
 *  - `emiseAt ?? createdAt` : sans aucune date d'origine connue on ne répare
 *    PAS (inventer un point de départ inventerait une ancienneté de créance) ;
 *  - si l'échéance reconstituée est déjà échue de plus de 60 jours, on la
 *    PERSISTE mais on ne crée AUCUNE relance au même passage. Une facture mal
 *    datée (reprise, import approximatif) produirait sinon d'emblée une relance
 *    J30 sur une créance dont l'ancienneté vient d'être devinée. Le palier
 *    tombera au run du lendemain, ce qui laisse une journée pour corriger la
 *    date à la main. Le passage en `en_retard`, lui, est appliqué : c'est un
 *    constat d'état, pas une sollicitation du client.
 */
async function handleFacturesRetard(): Promise<void> {
  const now = new Date();
  // Factures ouvertes échues OU sans échéance — hors avoirs et reprises
  // d'historique. Les brouillons sont exclus par le filtre de statut.
  const candidates = await prisma.factureFormation.findMany({
    where: {
      statut: { in: [...STATUTS_FACTURE_OUVERTE] },
      OR: [{ echeanceAt: { lt: now } }, { echeanceAt: null }],
      avoirDeId: null,
      estImportee: false,
      // QNC L02 — une facture d'essai n'est jamais relancée.
      ...FACTURE_HORS_ESSAI,
    },
    select: {
      id: true,
      numero: true,
      statut: true,
      echeanceAt: true,
      emiseAt: true,
      createdAt: true,
      montantTtcCents: true,
      montantHtCents: true,
      montantTvaCents: true,
      // 🔴 M7 (2026-08-27) — LE DÉBITEUR DÉCIDE DE QUI L'ON RÉCLAME.
      //
      // Sur une facture libellée à un financeur (subrogation), l'OPCO règle
      // l'organisme DIRECTEMENT : le client ne doit rien pour ce montant.
      // Mesuré en dev, ce cron proposait pourtant de le relancer — même
      // facture, même palier, aucune mention du financeur. L'opérateur qui
      // traitait sa pile n'avait aucun signal.
      //
      // ⚠️ On ne SUPPRIME pas la proposition : la créance existe toujours,
      // simplement l'OPCO en est le débiteur. La faire disparaître remplacerait
      // un mauvais rappel par un impayé INVISIBLE — pire.
      //
      // 🔑 Ces quatre champs ne sont pas choisis ici : ce sont EXACTEMENT ceux
      // que `resoudreDestinataireRelance` consomme. La proposition et l'envoi
      // dérivent ainsi du même résolveur — une note qui annonce l'OPCO est une
      // note dont l'envoi partira à l'OPCO. Deux dérivations séparées auraient
      // fini par se contredire, et c'est le pire des deux mondes : un écran qui
      // dit une chose et un e-mail qui en fait une autre.
      destinataire: true,
      destinataireNom: true,
      ...SELECT_LIENS_DEVIS_FACTURE,
      dossierFinancement: {
        select: {
          financeurNom: true,
          financeurContactNom: true,
          financeurContactEmail: true,
          numeroDossierExterne: true,
          subrogation: true,
        },
      },
      // Délai de paiement propre au client (F61) — base de la réparation.
      // `raisonSociale` / `opcoIdentifie` : consommés par le résolveur.
      client: {
        select: {
          delaiPaiementJours: true,
          raisonSociale: true,
          opco: true,
          opcoIdentifie: true,
          contactNom: true,
          contactEmail: true,
        },
      },
      payments: { where: { status: "succeeded" }, select: { amountCents: true } },
      avoirs: {
        where: { statut: { not: "annulee" } },
        select: { montantTtcCents: true, montantHtCents: true, montantTvaCents: true },
      },
    },
  });

  let marquees = 0;
  let proposees = 0;
  let echeancesReparees = 0;
  // M7 : combien de propositions visent l'OPCO et non le client.
  let subrogees = 0;
  for (const f of candidates) {
    // Reste dû NET (revue M3/M4) : TTC + avoirs (négatifs) − encaissements.
    // Créance éteinte (avoir total, trop-perçu) → ni retard, ni relance.
    const netDuCents = resteReclamableCents(f);
    if (netDuCents <= 0) continue;

    // ── Réparation de l'échéance manquante ────────────────────────────────
    let echeance = f.echeanceAt;
    let reparee = false;
    if (echeance === null) {
      const origine = f.emiseAt ?? f.createdAt;
      // Aucune date d'origine exploitable → on ne devine rien, on passe.
      if (origine === null) continue;
      echeance = calculerEcheanceFacture(origine, f.client?.delaiPaiementJours ?? null);
      await prisma.factureFormation.updateMany({
        // `echeanceAt: null` dans le `where` : idempotent et sans course — si un
        // autre chemin a posé l'échéance entre-temps, on n'écrase pas la sienne.
        where: { id: f.id, echeanceAt: null },
        data: { echeanceAt: echeance },
      });
      echeancesReparees++;
      reparee = true;
      console.log(
        `[formation-crons] factures-retard: échéance reconstituée pour ${f.numero} → ${echeance.toISOString().slice(0, 10)} (émission ${origine.toISOString().slice(0, 10)} + délai client)`,
      );
    }

    // Une échéance future (facture sans échéance mais pas encore due) n'est ni
    // en retard ni relançable : la réparation seule suffit pour ce passage.
    if (echeance.getTime() >= now.getTime()) continue;

    if (f.statut !== "en_retard") {
      await prisma.factureFormation.updateMany({
        // Filtre volontairement PLUS ÉTROIT que le SSOT : on ne repasse pas en
        // `en_retard` une ligne qui y est déjà (idempotence de l'écriture).
        where: { id: f.id, statut: { in: ["emise", "partiellement_payee"] } },
        data: { statut: "en_retard" },
      });
      marquees++;
    }

    const jours = Math.floor((now.getTime() - echeance.getTime()) / 86_400_000);

    // Échéance tout juste reconstituée ET déjà très ancienne : on laisse passer
    // un jour avant de proposer une relance (cf. en-tête).
    if (reparee && jours > 60) continue;

    // Une proposition par facture+palier (idempotent) — montant = SOLDE net.
    //
    // 🔴 L'échelle s'arrêtait à `j30` : au-delà de trente jours, plus AUCUNE
    // relance n'était proposée. La créance la plus ancienne — donc la plus en
    // danger — était la seule à ne plus jamais remonter à l'écran. L'échelle
    // complète (J1 → J60, mise en demeure incluse) vit dans `relance-paliers.ts`.
    const palier = palierPourJours(jours);
    if (palier === null) continue;
    const deja = await prisma.relanceProposee.findFirst({
      where: { factureFormationId: f.id, palier },
      select: { id: true },
    });
    if (deja !== null) continue;
    // Pas de relance proposée tant que le devis lié est dans son délai.
    if ((await refusPaiementFacture(f)) !== null) continue;
    // 🔴 M7 — LE DÉBITEUR, PAS SEULEMENT LA CRÉANCE.
    //
    // En subrogation, la relance change de destinataire : c'est le DOSSIER
    // FINANCEUR qu'on relance, pas le client. Le type `dossier_financeur`
    // existait déjà dans l'énumération et n'était produit nulle part — il est
    // fait pour ce cas.
    //
    // La note d'écran nomme explicitement le financeur et le dossier, pour que
    // l'opérateur ne puisse pas cliquer « relancer » en croyant s'adresser au
    // client. Sans elle, la seule différence serait un champ en base que
    // personne ne lit.
    const debiteur = resoudreDestinataireRelance({
      destinataire: f.destinataire,
      destinataireNom: f.destinataireNom,
      dossier: f.dossierFinancement,
      client: f.client,
    });
    const subroge = debiteur.qualite === "financeur";
    const solde = `${(netDuCents / 100).toFixed(2)} € TTC`;
    const echeanceFr = echeance.toLocaleDateString("fr-FR");

    await prisma.relanceProposee.create({
      data: {
        type: subroge ? "dossier_financeur" : "facture_retard",
        palier,
        factureFormationId: f.id,
        // ⚠️ Note INTERNE, affichée à l'admin dans le hub. Elle n'est PLUS le
        // corps de l'e-mail envoyé au client (ce jargon partait tel quel) : la
        // rédaction vit dans le gabarit `qualiopi-relance-impayee`, choisie par
        // le ton du palier.
        // 🔑 `debiteur.precision` et `debiteur.empechement` viennent du
        // résolveur, pas d'une phrase réécrite ici. L'empêchement mérite d'être
        // ANNONCÉ dès la proposition : sans contact financeur connu, l'envoi
        // sera refusé au clic — le dire maintenant évite un aller-retour, et
        // désigne le travail réel (renseigner le gestionnaire du dossier).
        // ⚠️ `debiteur.nom` est le nom du GESTIONNAIRE quand le dossier en porte
        // un (« M. Dupont ») — il n'a rien à faire dans « le règlement est dû
        // par … » : ce n'est pas lui qui doit, c'est son organisme. C'est
        // `precision` qui nomme le financeur ET le dossier.
        suggestion: subroge
          ? `SUBROGATION OPCO — ne pas relancer le client. Facture ${f.numero}, solde de ${solde} ` +
            `échu le ${echeanceFr} : le règlement est dû par le FINANCEUR, à relancer sur le ` +
            `dossier de financement — ${libellePalier(palier)}. ${debiteur.precision ?? ""}` +
            (debiteur.empechement !== null
              ? " ⚠️ Aucun e-mail de gestionnaire connu : l'envoi sera refusé tant que le dossier n'en porte pas."
              : "")
          : `Facture ${f.numero} — solde de ${solde} échu le ${echeanceFr} — ${libellePalier(palier)}.`,
      },
    });
    if (subroge) subrogees++;
    proposees++;
  }

  console.log(
    `[formation-crons] factures-retard: ${marquees} passée(s) en retard, ${proposees} relance(s) proposée(s) ` +
      `dont ${subrogees} vers l'OPCO (subrogation), ${echeancesReparees} échéance(s) manquante(s) reconstituée(s) ` +
      `— AUCUN email : toute relance d'impayé est déclenchée A LA MAIN`,
  );
}

/**
 * HORAIRE — rattrape les autofactures qui n'ont pas pu être émises.
 *
 * Le corps, son plafond et le tri refus / échec vivent dans
 * `server/qualiopi/remuneration/autofacture-rattrapage.ts` ; ici on déclenche
 * et on trace.
 *
 * 🔴 JUSQU'AU 2026-09-15, CE HANDLER APPELAIT `emettreAutofactureAction`. Sa
 * première ligne est `requireHabilitation("remunerer_formateur")`, qui lit la
 * session du navigateur : sous `tsx`, hors requête, elle levait. Le `catch`
 * comptait l'exception comme un refus, et le rattrapage n'a jamais émis une
 * seule pièce. Il appelle maintenant le service pur, le même que le bouton.
 * Garde : `autofacture-rattrapage.graphe-worker.spec.ts`.
 *
 * ⚠️ HORAIRE et non quotidien : un relevé validé à 9 h ne doit pas attendre le
 * lendemain pour que le formateur sache ce qu'on lui doit — et son délai de
 * 30 jours court depuis l'émission.
 *
 * ⚠️ Les relevés dont la fiche est INCOMPLÈTE (SIRET, TVA, mandat) sont refusés
 * à chaque passage, et c'est voulu : ils ne se rattrapent que par une saisie.
 * L'alerte `autofacture_a_emettre` porte la liste des manques ; ce cron les
 * compte sans bruit. Une PANNE, elle, se voit : `console.error` avec le relevé,
 * et une trace que la même alerte lit quand elle se répète.
 *
 * Import paresseux : évite de charger la chaîne PDF au démarrage du worker.
 * Une erreur de SÉLECTION remonte à BullMQ (job en échec, visible) : elle n'est
 * pas avalée ici.
 */
async function handleAutofactures(): Promise<void> {
  const { rattraperAutofactures, ligneJournalRattrapage } =
    await import("@/server/qualiopi/remuneration/autofacture-rattrapage");
  const bilan = await rattraperAutofactures();
  if (bilan.candidats === 0) return;
  const { niveau, ligne } = ligneJournalRattrapage(bilan);
  console[niveau](ligne);
}

// ─────────────────────────────────────────────────────────────────────────────
// Worker dispatcher (exporté pour test d'intégration)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 05:00 UTC — génère les BROUILLONS des plans récurrents échus.
 * Telegram interne pour signaler les brouillons à valider — l'émission et
 * l'envoi restent des clics admin (aucune facture ne part seule).
 */
async function handlePlansRecurrents(): Promise<void> {
  // Import paresseux : évite de charger la chaîne PDF/config au chargement du
  // worker (et dans son spec d'intégration).
  const { genererBrouillonsPlansEchus } =
    await import("@/server/qualiopi/financements/plan-recurrent");
  const { generes, clos } = await genererBrouillonsPlansEchus(new Date());
  if (generes > 0) {
    await sendTelegramFacturation(
      `🧾 ${generes} brouillon${generes > 1 ? "s" : ""} de facture récurrente à valider dans le Hub facturation`,
    );
  }
  console.log(
    `[formation-crons] plans-recurrents: ${generes} brouillon(s) généré(s), ${clos} plan(s) clos — émission MANUELLE`,
  );
}

/** Telegram best-effort (le module telegram est booking-agnostique). */
async function sendTelegramFacturation(body: string): Promise<void> {
  try {
    const { sendTelegram } = await import("@/lib/telegram");
    await sendTelegram({ tag: "AUTO", body, silent: true });
  } catch {
    // Best-effort.
  }
}

/**
 * Daily 08:30 UTC — relance les questionnaires ENVOYÉS restés sans réponse.
 *
 * 🔴 Constaté sur le premier dossier réel : les questionnaires partaient
 * (satisfaction-j1, suivi-j30), puis PLUS RIEN. Aucune relance, et l'indicateur
 * 30 restait à « 0 appréciation » pendant que tout le monde croyait le
 * processus complet. La trace des relances (`relanceCount`,
 * `derniereRelanceAt`) est aussi la PREUVE, devant l'auditeur, que le recueil
 * est réellement organisé — une non-réponse d'un tiers n'est pas une faute de
 * l'organisme, l'absence de tentative tracée, si.
 *
 * Calendrier : 1ʳᵉ relance à J+3 après l'envoi, 2ᵉ à J+7 après la 1ʳᵉ
 * (≈ J+10). PLAFOND À 2 : au-delà, on n'insiste plus par email — la relance
 * téléphonique manuelle prend le relais, depuis le bloc « Retours en attente »
 * de la console.
 *
 * Même doctrine que satisfaction-j1 : la sélection porte sur l'ÉTAT du dossier
 * (envoyé, sans réponse, relance due), jamais sur une fenêtre horaire — un cron
 * raté un matin se rattrape le lendemain. Borne à 90 jours : au-delà, relancer
 * exhume des dossiers clos.
 */
async function handleRelanceQuestionnaires(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] relance-questionnaires: stub DB, skip");
    return;
  }

  const now = new Date();
  const j3 = new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000);
  const j7 = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const plafond90j = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  const questionnaires = await prisma.questionnaire.findMany({
    where: {
      reponduAt: null,
      envoyeAt: { not: null, gte: plafond90j },
      // 🔴 Le positionnement a son PROPRE canal (`formation-crons.positionnement`).
      //
      // Il est devenu éligible ici le jour où l'envoi initial a enfin posé
      // `envoyeAt`. Or ce cron-ci ne connaît QUE la distance à l'envoi : il
      // ignore la date de début de session, et relancerait donc un
      // positionnement jusqu'à 90 jours APRÈS le début — voire après la fin — de
      // la formation. `gestePositionnement` l'interdit explicitement : recueilli
      // après le début, le positionnement ne mesure plus le besoin d'entrée, la
      // pièce serait datée et FAUSSE. Deux calendriers sur le même compteur
      // rendraient de surcroît la trace inexplicable devant un auditeur (1ʳᵉ
      // relance à J+3 ou J+4 selon le cron qui a gagné la course).
      type: { not: "positionnement" },
      OR: [
        // 1ʳᵉ relance : envoyé depuis ≥ 3 jours, jamais relancé.
        { relanceCount: 0, envoyeAt: { lte: j3 } },
        // 2ᵉ relance : 1ʳᵉ relance depuis ≥ 7 jours. Le plafond de 2 est
        // STRUCTUREL : aucune branche ne matche relanceCount ≥ 2.
        { relanceCount: 1, derniereRelanceAt: { lte: j7 } },
      ],
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;
  for (const q of questionnaires) {
    try {
      // 🔴 `D5-1-C1` — le compteur suit l'envoi RÉEL. La trace `relanceCount`,
      // elle, est posée dans le service APRÈS vérification : un envoi qui
      // échoue n'épuise donc plus le plafond de deux relances. Sans cela, la
      // voie de relance se fermait sans qu'un seul message soit parti.
      if (await envoyerRelanceQuestionnaire(q.id)) {
        ok++;
      } else {
        ko++;
      }
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] relance-questionnaires: erreur questionnaire ${q.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] relance-questionnaires: ${ok} relances enqueuées, ${ko} erreurs (${questionnaires.length} dues)`,
  );
}

/**
 * Daily 08:15 UTC — enquête ENTREPRISE aux contacts clients (J+30).
 *
 * 🔴 L'indicateur 30 exige des appréciations d'AU MOINS DEUX sources. Le retour
 * stagiaire est automatisé depuis toujours ; celui de l'ENTREPRISE cliente
 * n'avait aucun canal — il se tapait à la main dans la console. Le contact
 * client reçoit une page publique à jeton ; sa réponse est versée
 * automatiquement en appréciation « entreprise ».
 *
 * Même doctrine anti-fenêtre que satisfaction-j1 : sélection sur l'ÉTAT
 * (session réalisée depuis ≥ 30 jours, enquête jamais envoyée), pas sur
 * l'heure de passage. Borne à 90 jours.
 */
async function handleEnqueteEntrepriseJ30(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] enquete-entreprise-j30: stub DB, skip");
    return;
  }

  const now = new Date();
  const j30 = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
  const plafond90j = new Date(now.getTime() - 90 * 24 * 60 * 60 * 1000);

  const sessions = await prisma.trainingSession.findMany({
    where: {
      statut: "realisee",
      dateFin: { gte: plafond90j, lte: j30 },
      // 🔴 2026-08-26 — `type: "entreprise"` AJOUTÉ. La sélection ne portait
      // que sur `contactEmail`, jamais sur le TYPE du client. Mesuré en dev :
      // « Camille Berger », client PARTICULIER, recevait l'enquête. Et le
      // gabarit n'a rien de neutre — il dit « Votre avis d'entreprise
      // cliente », « ce que votre entreprise a pensé », « les effets attendus
      // dans votre activité ». Un particulier qui a payé SA PROPRE formation
      // se voyait donc demander ce que son entreprise pensait du stage de son
      // salarié.
      //
      // Deux dégâts, pas un : la personne reçoit un message absurde, ET la
      // mesure « satisfaction entreprise » se remplit de réponses qui ne
      // viennent d'aucune entreprise — un indicateur Qualiopi pollué à sa
      // source.
      client: { type: "entreprise", contactEmail: { not: null } },
      // Jamais envoyée : aucune enquête entreprise expédiée sur cette session.
      // (Le questionnaire est ancré sur une inscription de la session.)
      NOT: {
        enrollments: {
          some: {
            questionnaires: {
              some: { type: "satisfaction_entreprise", envoyeAt: { not: null } },
            },
          },
        },
      },
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;
  for (const session of sessions) {
    try {
      // 🔴 `D5-1-C1` (2026-08-20) — la trace n'est posée QUE si l'envoi est
      // réellement parti. `enqueueEmail` ne lève pas quand la file est absente
      // ou qu'une règle gare le message en corbeille : elle rend « non envoyé ».
      // Poser `envoyeAt` malgré tout écartait DÉFINITIVEMENT le destinataire du
      // rattrapage — la reconstitution littérale de l'incident « aucune
      // convocation jamais envoyée ».
      if (!(await envoyerEnqueteEntreprise(session.id))) {
        ko++;
        continue;
      }
      // Marque l'envoi — même contrat d'idempotence que satisfaction-j1.
      await prisma.questionnaire.updateMany({
        where: {
          type: "satisfaction_entreprise",
          envoyeAt: null,
          enrollment: { sessionId: session.id },
        },
        data: { envoyeAt: new Date() },
      });
      ok++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] enquete-entreprise-j30: erreur session ${session.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] enquete-entreprise-j30: ${ok} enquêtes enqueuées, ${ko} erreurs (${sessions.length} candidates)`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Parcours vente — expiration des devis (SPEC_PART5 §D.10)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Daily 06:45 UTC — passe `envoye → expire` les devis dont le dernier jour de
 * validité (heure de Paris) est terminé.
 *
 * 🔴 Avant ce cron, AUCUN chemin ne posait jamais ce statut à l'échéance : seul
 * `reviseDevisAction` l'écrivait (en expirant l'ancienne version d'un devis
 * révisé). Un devis mort depuis des mois restait « envoyé » pour toujours —
 * le tableau de bord mentait, et `createSessionAction` refusait le devis sans
 * que rien n'explique pourquoi.
 *
 * Statut seul, AUCUN email (même politique que factures-retard). Les alertes
 * `devis_expire_j7` / `devis_expire` (évaluateur, 07:00) s'appuient sur l'état
 * posé ici — d'où l'horaire AVANT le job alertes.
 *
 * ## Relance J+3 (même passage)
 *
 * Un devis `envoye` sans réponse depuis 3 jours fait l'objet d'une PROPOSITION
 * de relance dans le hub facturation (envoi = clic admin, jamais automatique) —
 * la mécanique exacte de `quote-pending-reminder` côté booking, appliquée aux
 * devis CRM. Distincte de l'alerte `devis_sans_reponse` (J+7, évaluateur) :
 * la RelanceProposee est une ACTION proposée, l'alerte une ESCALADE de
 * pilotage (cf. `relance-paliers.ts`). L'expiration est posée AVANT la
 * sélection : un devis échu ce matin ne reçoit pas de relance de courtoisie.
 */
async function handleDevisExpiration(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] devis-expiration: stub DB, skip");
    return;
  }
  const now = new Date();

  // A4 — un devis DÉJÀ signé par le client (signature non révoquée) n'attend plus
  // que la contresignature de l'organisme : il ne doit ni expirer ni être relancé.
  // Le filtre est posé DANS chaque requête (jamais via une liste d'ids calculée
  // avant) : une signature peut arriver entre deux requêtes.
  // Limite connue : si le client signe à l'instant exact du passage, la
  // contresignature peut encore refuser un devis « expire » (acceptée).
  // Forme POSITIVE (OR) : voir `pas-signe-par-le-client.ts`.

  // Les lignes candidates sont verrouillées AVANT l'écriture, par leur instruction : un devis en
  // cours de signature est attendu, puis écarté par le filtre relu.
  // Un devis reste signable tout son dernier jour : seuls les jours TERMINÉS expirent.
  const seuil = seuilExpirationDevis(now);
  const res = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id::text AS id FROM devis WHERE statut = 'envoye' AND date_validite < ${seuil} ORDER BY id FOR NO KEY UPDATE`;
    return tx.devis.updateMany({
      where: { statut: "envoye", dateValidite: { lt: seuil }, ...pasSigneParLeClient },
      data: { statut: "expire" },
    });
  });

  const dormants = await prisma.devis.findMany({
    where: {
      statut: "envoye",
      sentAt: { not: null, lte: new Date(now.getTime() - 3 * 86_400_000) },
      ...pasSigneParLeClient,
    },
    select: {
      id: true,
      numero: true,
      dateValidite: true,
      client: { select: { raisonSociale: true } },
    },
  });
  let proposees = 0;
  for (const d of dormants) {
    // Une proposition par devis (palier unique j3) — idempotent entre passages.
    const deja = await prisma.relanceProposee.findFirst({
      where: { devisId: d.id, palier: "j3" },
      select: { id: true },
    });
    if (deja !== null) continue;
    await prisma.relanceProposee.create({
      data: {
        type: "devis_sans_reponse",
        palier: "j3",
        devisId: d.id,
        suggestion: `Devis ${d.numero} (${d.client.raisonSociale}) envoyé sans réponse depuis 3 jours — valable jusqu'au ${d.dateValidite.toLocaleDateString("fr-FR")} — relance de courtoisie.`,
      },
    });
    proposees++;
  }

  console.log(
    `[formation-crons] devis-expiration: ${res.count} devis passé(s) envoye→expire, ${proposees} relance(s) J+3 proposée(s) (${dormants.length} sans réponse) — AUCUN email client (manuel)`,
  );
}

/**
 * Fraîcheur des offres d'emploi (hebdo lundi 08:15). Détecte les offres dont le
 * datePosted effectif (celui du JSON-LD Google for Jobs) dépasse le seuil et le
 * rappelle sur Telegram (groupe 💼 Candidatures). La republication reste un clic
 * HUMAIN en console (« Republier ») — jamais de rafraîchissement automatique de
 * date sans retouche réelle de l'offre (fausse fraîcheur = pénalité Google).
 */
async function handleOffresFraicheur(): Promise<void> {
  const { listStaleJobPostings, JOB_OFFER_FRESHNESS_MAX_DAYS } =
    await import("@/server/careers/freshness");
  const stale = await listStaleJobPostings(new Date());
  if (stale.length === 0) {
    console.log("[formation-crons] offres-fraicheur: 0 offre à republier");
    return;
  }
  const { notify } = await import("@/server/notifications");
  await notify({
    category: "JOB_OFFERS_STALE",
    payload: {
      thresholdDays: JOB_OFFER_FRESHNESS_MAX_DAYS,
      offers: stale.map((o) => ({ title: o.title, daysOld: o.daysOld, kind: o.kind })),
    },
    // Un rappel par jour maximum, même si le job est rejoué (retry BullMQ).
    dedupKey: `job-offers-stale-${new Date().toISOString().slice(0, 10)}`,
  });
  console.log(
    `[formation-crons] offres-fraicheur: ${stale.length} offre(s) > ${JOB_OFFER_FRESHNESS_MAX_DAYS} j signalée(s) sur Telegram`,
  );
}

/**
 * N2 — fin d'annonce (quotidien 08:30 UTC). Les offres ouvertes dont `validThrough`
 * est passée depuis moins de 48 h reçoivent un `URL_UPDATED` (la page reste en 200,
 * en noindex) : Google la relit et retire l'annonce. Un envoi par offre, marqueur
 * Redis `envoye:offre-fin:<slug>:<date>`. Éteint par défaut : `OFFRES_FIN_NOTIFIER_ENABLED=true`,
 * et sans effet tant que `GOOGLE_INDEXING_API_ENABLED` n'est pas à true (aucun marqueur posé).
 */
async function handleOffresFinAnnonce(): Promise<void> {
  const { notifierFinsDAnnonce } = await import("@/server/careers/fin-annonce");
  const { enqueueGoogleIndexingForUrls } = await import("@/server/content-gen/indexing/enqueue");
  const { redis } = await import("@/lib/redis");
  const { SLUGS_OFFRES_REDIRIGEES } = await import("@/lib/careers/job-offers");
  const now = new Date();
  const r = await notifierFinsDAnnonce({
    now,
    interrupteurAllume:
      process.env.OFFRES_FIN_NOTIFIER_ENABLED === "true" &&
      process.env.GOOGLE_INDEXING_API_ENABLED === "true",
    lister: async () => {
      const rows = await prisma.jobOffer.findMany({
        where: {
          status: "published",
          filledAt: null,
          // Seules les offres tier 1 ont porté un JobPosting ; les autres n'ont rien à retirer.
          indexationTier: "tier_1_indexable",
          validThrough: { gte: new Date(now.getTime() - 48 * 3_600_000), lt: now },
        },
        select: { slug: true, validThrough: true },
      });
      // Décision du 09/12 : toute offre publiée non pourvue porte un JobPosting (vivier compris).
      // Seules les adresses redirigées sont écartées : leur page ne répond plus 200.
      return rows.filter((o) => !SLUGS_OFFRES_REDIRIGEES.includes(o.slug));
    },
    // SET NX : vrai si le marqueur existait déjà. Posé AVANT l'envoi : au pire un envoi
    // manqué, jamais un doublon.
    dejaEnvoye: async (cle) => (await redis.set(cle, "1", "EX", 30 * 24 * 3600, "NX")) === null,
    liberer: async (cle) => {
      await redis.del(cle);
    },
    envoyer: async (url) => {
      const { googleEnqueued } = await enqueueGoogleIndexingForUrls({
        entityId: `joboffer-fin-${url.split("/").pop()}`,
        urls: [url],
        origin: "cron",
        lifecycleEvent: "update",
      });
      return googleEnqueued;
    },
  });
  console.log(`[formation-crons] offres-fin-annonce: ${r.envoyees.length} offre(s) notifiée(s)`);
}

// ─────────────────────────────────────────────────────────────────────────────
// J-0 — les liens de signature partent le matin même
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Émet et envoie les liens de signature des sessions qui COMMENCENT aujourd'hui.
 *
 * 🔴 Pourquoi ce cron existe. Sur le premier dossier réel, AXI-SESS-2026-005,
 * la stagiaire n'a jamais pu émarger : l'émission des liens était un geste
 * manuel, sur un écran qu'il fallait penser à ouvrir le bon jour. Rien ne le
 * rappelait, et la seule alerte possible se levait trois jours plus tard, soit
 * un jour après l'expiration des jetons.
 *
 * La frontière du plan est respectée : **envoyer un lien de signature n'engage
 * pas l'organisme** — c'est SIGNER qui engage, et signer reste le geste du
 * stagiaire. L'automatiser est donc légitime, au même titre que la convocation.
 *
 * ⚠️ LA GARDE QUI COMPTE : on ne sert QUE les inscrits dont aucun lien vivant
 * n'est entre les mains de quelqu'un (`remise-lien.ts`). Sans elle, une session
 * de trois jours verrait ses liens réémis chaque matin — et comme toute
 * émission révoque la précédente, les stagiaires arriveraient le jour 2 avec un
 * lien mort dans leur boîte. Un lien remis sert TOUTES les journées : il expire
 * 48 h après la fin de session, jamais le soir du premier jour.
 *
 * Le calendrier qui en résulte : le lien part avec le rappel J-7 ou le rappel
 * de la veille quand les journées sont confirmées à temps (et il y est marqué
 * remis) ; sinon au premier passage horaire du jour de la séance — 00:05 UTC,
 * donc dans la nuit — ou, pour une session créée le jour même, dans l'heure.
 *
 * ⚠️ Une session sans journée déclarée n'est PAS forcée : `creerTokenInscription`
 * refuse, et il a raison — une feuille sans horaires réels est insuffisamment
 * probante. Le cron le journalise ; l'alerte `session_sans_dispositif_emargement`
 * le rend visible dans la console le jour même.
 */
/**
 * Frontière entre l'ancienne sémantique des jetons d'émargement et la nouvelle.
 *
 * Déplacée dans `emargement/remise-lien.ts` (2026-09-15), avec les trois autres
 * raisons de ne pas remplacer un lien : le service d'envoi en a besoin, et il
 * ne peut pas importer ce fichier. Ré-exportée ici pour ses lecteurs existants.
 */
export { SEUIL_ENVOYE_AT } from "@/server/qualiopi/emargement/remise-lien";

async function handleLiensEmargementJ0(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] liens-emargement-j0: stub DB, skip");
    return;
  }

  const now = new Date();
  // 🔴 S5 (2026-08-26) — PLUS DE FENÊTRE JOUR UTC (résidu M2). L'ancienne
  // sélection était `dateDebut ∈ [minuit UTC ; minuit+24h[` au SEUL passage de
  // 06:00 : une session créée à 10 h pour l'après-midi — le cas ordinaire, cf.
  // AXI-SESS-2026-005 — ne rencontrait aucun passage avant son démarrage, et
  // la stagiaire ne pouvait pas émarger. Même correctif que convocation-j5
  // (queues.ts en documente le motif) : le cron passe à l'HORAIRE, et la
  // sélection devient un ÉTAT — session qui commence aujourd'hui OU commencée
  // depuis moins de 24 h, sans jeton vivant. La garde anti-réémission
  // ci-dessous fait qu'un passage horaire ne réémet jamais des liens vivants.
  const finJour = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 0, 0, 0, 0) +
      24 * 60 * 60 * 1000,
  );
  const borneBasse24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const sessions = await prisma.trainingSession.findMany({
    where: {
      statut: { in: ["planifiee", "en_cours"] },
      // Plafond : on n'émet pas les liens d'une session de demain.
      dateDebut: { lt: finJour },
      // 🔴 2026-09-15 — CHAQUE JOURNÉE, et plus seulement les 24 h qui suivent
      // le début. `dateDebut ≥ now-24h` seul laissait hors du champ le deuxième
      // et le troisième jour d'une session : un inscrit ajouté en cours de
      // route, ou un lien refusé le premier jour faute d'horaires confirmés,
      // n'était plus jamais servi. La borne sur `dateDebut` reste dans le `OR` :
      // la sélection ne peut que s'élargir.
      OR: [{ dateDebut: { gte: borneBasse24h } }, { dateFin: { gte: borneBasse24h } }],
      // 🔴 2026-09-15 — LA GARDE EST À L'INSCRIPTION, plus à la session.
      //
      // Depuis le 2026-09-06 elle lisait `envoyeAt` (fabriquer n'est pas
      // envoyer — vécu sur AXI-SESS-2026-001). Mais elle le lisait sous un
      // `enrollments: { none: … }` : UN inscrit servi — renvoi ciblé depuis la
      // console, lien joint au rappel J-7 — écartait la session entière, et tous
      // les autres restaient sans rien.
      //
      // On cherche désormais un inscrit actif qui ATTEND son lien : aucun jeton
      // vivant entre les mains de quelqu'un (remis, héritage, ouvert, ou
      // fabriqué aujourd'hui pour la salle). La règle vit dans
      // `remise-lien.ts`, où le service la rejoue en mémoire inscrit par
      // inscrit : ce `where` ne sert qu'à ne pas réveiller une session sans
      // travail.
      enrollments: {
        some: {
          ...inscriptionsActives(),
          trainee: { deletedAt: null },
          emargementTokens: { none: whereJetonIntouchable(now) },
        },
      },
    },
    select: {
      id: true,
      numero: true,
      // QNC L06 — repère les sessions servies par le rappel de demi-journée.
      estTestInterne: true,
      _count: { select: { jours: true } },
    },
    take: 50,
  });

  // QNC L06 — sous `qualiopi.emargement.actif`, une session reçoit un lien par
  // demi-journée (rappel ci-dessous), jamais le lien unique d'ici.
  const emargementDemiJournee = await import("@/server/qualiopi/emargement/demi-journee/rappel");
  const { estActifPour } = await import("@/server/qualiopi/socle/interrupteurs");
  const etatEmargement = await emargementDemiJournee.etatInterrupteurPourCron();

  let traitees = 0;
  let sansJournees = 0;
  let enEchec = 0;

  for (const session of sessions) {
    if (estActifPour(etatEmargement, session)) continue;
    if (session._count.jours === 0) {
      sansJournees++;
      console.error(
        `[formation-crons] liens-emargement-j0: ${session.numero} commence aujourd'hui SANS journée déclarée — ` +
          `aucun lien ne peut être émis, personne ne pourra signer. Déclarez les journées puis envoyez les liens.`,
      );
      continue;
    }
    try {
      // ⚠️ Import DYNAMIQUE, et pas en tête de fichier. `envoi-liens.ts` tire
      // `queues.ts`, qui instancie une file BullMQ au chargement du module. En
      // tête, il entrerait dans le graphe de CE fichier — que plusieurs specs
      // chargent en simulant `notifications-service` pour couper précisément
      // cette chaîne. Elles se sont mises à échouer au collect, sur un module
      // qu'elles ne testent pas. Même raisonnement que le commentaire de
      // `types.ts` sur le cycle worker ↔ queues.
      const { envoyerLiensPourSession } = await import("@/server/qualiopi/emargement/envoi-liens");
      const r = await envoyerLiensPourSession({
        sessionId: session.id,
        origine: "cron-j0",
        // Seulement les inscrits dont aucun lien n'est entre les mains de
        // quelqu'un : un envoi révoque le lien précédent, on ne tue pas celui
        // qui sert.
        cible: "sans_lien_remis",
      });
      if (r.ok) {
        if (r.envoyes > 0) traitees++;
        if (r.echecs.length > 0) {
          console.error(
            `[formation-crons] liens-emargement-j0: ${session.numero} — ${r.echecs.length} stagiaire(s) sans lien : ` +
              r.echecs.map((e) => `${e.stagiaireNom} (${e.motif})`).join(" · "),
          );
        }
      } else {
        enEchec++;
        console.error(`[formation-crons] liens-emargement-j0: ${session.numero} — ${r.motif}`);
      }
    } catch (err) {
      enEchec++;
      console.error(
        `[formation-crons] liens-emargement-j0: erreur session ${session.numero}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  console.log(
    `[formation-crons] liens-emargement-j0: ${traitees} session(s) servie(s), ` +
      `${sansJournees} sans journée déclarée, ${enEchec} en échec ` +
      `(${sessions.length} session(s) sans lien vivant, démarrant aujourd'hui ou depuis < 24 h)`,
  );

  // QNC L06 — le rappel au début de chaque demi-journée (sans effet si éteint).
  if (etatEmargement !== "eteint") {
    const bilan = await emargementDemiJournee.envoyerRappelsDemiJournee(now);
    for (const echec of bilan.echecs) {
      console.error(`[formation-crons] liens-emargement-j0: rappel demi-journée — ${echec}`);
    }
    console.log(
      `[formation-crons] liens-emargement-j0: rappels de demi-journée — ${bilan.envoyes} envoyé(s) ` +
        `sur ${bilan.sessions} session(s), ${bilan.echecs.length} échec(s)`,
    );
  }

  // QNC NC6 (lot présence) — la confirmation de présence : demande (J-3 à J-1), relance,
  // information de l'entreprise (J-1). Sans effet si `qualiopi.presence.actif` est éteint.
  // Dans son PROPRE try/catch : une erreur ici est journalisée et ne casse jamais les rappels
  // ci-dessus. Aucun job BullMQ de plus : on réutilise ce passage horaire.
  try {
    const { envoyerConfirmationsPresence } =
      await import("@/server/qualiopi/confirmation-presence/envois");
    const bilan = await envoyerConfirmationsPresence(now);
    for (const echec of bilan.echecs) {
      console.error(`[formation-crons] liens-emargement-j0: confirmation de présence — ${echec}`);
    }
    if (bilan.demandes + bilan.relances + bilan.informations + bilan.echecs.length > 0) {
      console.log(
        `[formation-crons] liens-emargement-j0: confirmation de présence — ${bilan.demandes} demande(s), ` +
          `${bilan.relances} relance(s), ${bilan.informations} information(s) entreprise, ` +
          `${bilan.echecs.length} échec(s)`,
      );
    }
  } catch (err) {
    console.error(
      "[formation-crons] liens-emargement-j0: confirmation de présence en erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Contresignature — la DEMANDE part seule (2026-09-15)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Horaire à :25 — demande au formateur de contresigner les demi-journées que
 * ses stagiaires ont signées, une fois la journée terminée.
 *
 * 🔴 Sur AXI-SESS-2026-001, la stagiaire a signé et aucune contresignature n'a
 * jamais été recueillie : rien ne la demandait. Elle reste NON BLOQUANTE pour
 * l'attestation (décision de Will) ; ce cron ne signe rien à la place de
 * personne, il DEMANDE — une demande par journée signée, deux rappels au plus,
 * jamais entre 21 h et 8 h (heure de Paris).
 * Tout vit dans `demande-contresignature.ts` ; ici on déclenche et on dit ce
 * qui s'est passé, même quand il ne s'est rien passé.
 */
async function handleDemandesContresignature(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] demandes-contresignature: stub DB, skip");
    return;
  }
  // Import DYNAMIQUE : le service tire `queues.ts` — même raison que
  // `envoi-liens` plus haut.
  const { envoyerDemandesContresignature } =
    await import("@/server/qualiopi/emargement/demande-contresignature");
  const b = await envoyerDemandesContresignature(new Date());
  if (b.horsPlage) {
    // Jamais la nuit : le passage se DIT, pour qu'on ne le confonde pas avec un
    // cron qui ne tourne plus.
    console.log(
      "[formation-crons] demandes-contresignature: hors plage 08:00-21:00 (Paris), rien tenté",
    );
    return;
  }
  const ligne =
    `[formation-crons] demandes-contresignature: ${b.envoyees} demande(s) envoyée(s), ` +
    `${b.enAttente} journée(s) en attente du prochain rappel, ${b.plafonnees} au plafond, ` +
    `${b.sansFormateur} demi-journée(s) sans formateur membre, ${b.retenues} adresse(s) retenue(s), ` +
    `${b.echecs} échec(s) (${b.sessions} session(s) examinée(s))`;
  if (b.echecs > 0 || b.sansFormateur > 0 || b.retenues > 0) console.error(ligne);
  else console.log(ligne);
}

// ─────────────────────────────────────────────────────────────────────────────
// Cycle de vie du FORMATEUR sur une session (2026-09-03)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Horaire :25 — le moteur des missions de formateur indépendant (lots L11c et
 * L11h). Chaque étape lit ses interrupteurs et sa fenêtre (8 h - 19 h, Paris) :
 * coupés, rien n'est lu au-delà d'eux.
 */
async function handleMoteurMissions(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const maintenant = new Date();
  // Import À LA DEMANDE : le moteur tire le générateur de lettres et
  // l'adaptateur d'envoi, que ce worker n'a pas à charger au démarrage.
  const { dansLaFenetre, passerMoteurMissions } =
    await import("@/server/qualiopi/formateurs-independants/moteur-mission");
  const { proposerRangsSuivants } =
    await import("@/server/qualiopi/formateurs-independants/choix-formateur-service");
  const moteur = await passerMoteurMissions(maintenant);
  // Lot C (M16) — relance (à mi-délai) et expiration des propositions À L'HEURE,
  // pas une fois par jour. `formateurs.choix_cartes` éteint : rien.
  const { passerRelancesPropositionsHoraires } =
    await import("@/server/qualiopi/formateurs-independants/relances-propositions-horaires");
  const relances = await passerRelancesPropositionsHoraires(maintenant);
  // Lot C (M16) — F21 : l'alerte interne à 90 jours (mêmes interrupteurs que la relance).
  const { passerAlerteNda } =
    await import("@/server/qualiopi/formateurs-independants/relances-missions");
  await passerAlerteNda(maintenant);
  // Lot G2 — l'alerte interne à J+10 du bilan de fin de formation manquant.
  // `formateurs.bilan_fin_formation` éteint : rien n'est lu au-delà de l'interrupteur.
  const { passerAlerteBilanFinFormation } =
    await import("@/server/qualiopi/formateurs-independants/bilan-fin-formation/relance");
  await passerAlerteBilanFinFormation(maintenant);
  if (relances.relancees + relances.sansReponse + relances.expirees > 0) {
    console.log(
      `[formation-crons] propositions (horaire): ${relances.relancees} relance(s), ` +
        `${relances.sansReponse} sans réponse dans le délai, ${relances.expirees} expirée(s)`,
    );
  }
  const suivants = dansLaFenetre(maintenant)
    ? await proposerRangsSuivants(maintenant)
    : { proposes: 0, aPourvoir: 0 };
  if (moteur.reevaluees + suivants.proposes + suivants.aPourvoir > 0) {
    console.log(
      `[formation-crons] moteur-missions: ${moteur.reevaluees} mission(s) réévaluée(s), ` +
        `${moteur.lettres} lettre(s) émise(s), ${suivants.proposes} choix suivant(s) proposé(s)`,
    );
  }
}

/**
 * Quotidien 08:10 UTC — relance les propositions de mission sans réponse
 * depuis trois jours (une fois), puis expire celles dont la session a démarré.
 * Tout le travail vit dans le service : le cron ne fait que l'appeler et dire
 * ce qui s'est passé.
 */
async function handleMissionsFormateur(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] missions-formateur: stub DB, skip");
    return;
  }
  const maintenant = new Date();
  const bilan = await relancerEtExpirerMissions(maintenant);
  console.log(
    `[formation-crons] missions-formateur: ${bilan.relancees} relance(s) envoyée(s), ` +
      `${bilan.sansReponse} sans réponse dans le délai (session libérée), ` +
      `${bilan.expirees} proposition(s) expirée(s), ${bilan.erreurs} erreur(s)`,
  );
  // Lot L11h — le choix suivant des sessions libérées (interrupteur
  // `formateurs.rang_suivant` ; coupé : rien n'est lu au-delà de l'interrupteur).
  // Import À LA DEMANDE : le module tire l'adaptateur d'envoi, que ce worker
  // n'a pas à charger tant que rien ne s'allume.
  const { proposerRangsSuivants } =
    await import("@/server/qualiopi/formateurs-independants/choix-formateur-service");
  const suivants = await proposerRangsSuivants(maintenant);
  if (suivants.proposes > 0 || suivants.aPourvoir > 0) {
    console.log(
      `[formation-crons] missions-formateur: ${suivants.proposes} choix suivant(s) proposé(s), ` +
        `${suivants.aPourvoir} session(s) à pourvoir`,
    );
  }
}

/**
 * Sélection par ÉTAT, pas par date : les affectations d'une session planifiée
 * qui démarre dans la fenêtre et dont la trace d'envoi est vide. Une
 * affectation posée à J-3 reçoit donc sa convocation au passage suivant — au
 * lieu de la manquer parce que « J-7 est passé ».
 */
/**
 * 🔴 Deux messages d'infos pratiques le MÊME JOUR ne renseignent qu'une fois.
 *
 * Les deux crons sélectionnent indépendamment, sur deux champs distincts et
 * dans deux fenêtres qui se CHEVAUCHENT (7,5 j et 36 h). Une affectation posée
 * à J-1 tombe donc dans les deux : le formateur reçoit la convocation le matin,
 * puis le rappel quelques heures plus tard — et les deux gabarits partagent le
 * même `InfosPratiquesFormateurBloc`, donc c'est deux fois le même contenu.
 *
 * Ce n'est pas une perte d'information (rien ne manque jamais au formateur,
 * quel que soit celui des deux qui part), c'est une perte de crédit : un
 * expéditeur qui écrit deux fois la même chose dans la journée se fait filtrer,
 * et le message de la veille au soir — le seul qu'on veut vraiment voir lu —
 * arrive derrière un doublon.
 */
const DELAI_ANTI_DOUBLON_MS = 24 * 60 * 60 * 1000;

async function affectationsAConvoquer(
  now: Date,
  fenetreMs: number,
  trace: "convocationJ7EnvoyeeAt" | "rappelJ1EnvoyeAt",
): Promise<Array<{ id: string }>> {
  const plafond = new Date(now.getTime() + fenetreMs);

  /**
   * La condition est ASYMÉTRIQUE, et c'est voulu.
   *
   * - Le RAPPEL se tait si la convocation est partie il y a moins de 24 h. Au
   *   delà, il reprend son rôle : une convocation vieille de cinq jours ne
   *   dispense pas de rappeler la veille.
   * - La CONVOCATION se tait dès que le rappel est parti, sans condition de
   *   délai. Le rappel ne part qu'à moins de 36 h du début ; une convocation
   *   qui suivrait arriverait forcément APRÈS lui, pour annoncer un événement
   *   déjà annoncé. Il n'existe aucun délai qui la rende de nouveau utile.
   *
   * On filtre à la SÉLECTION plutôt que de poser la trace de l'autre message :
   * écrire `rappelJ1EnvoyeAt` sans avoir envoyé de rappel ferait mentir la
   * seule colonne où l'on relit ce que le formateur a reçu — et cette colonne
   * est lue ailleurs, notamment par l'alerte `session_contact_sur_place_absent`
   * pour savoir si l'e-mail muet est déjà parti.
   */
  const pasDeDoublon =
    trace === "rappelJ1EnvoyeAt"
      ? {
          OR: [
            { convocationJ7EnvoyeeAt: null },
            {
              convocationJ7EnvoyeeAt: {
                lt: new Date(now.getTime() - DELAI_ANTI_DOUBLON_MS),
              },
            },
          ],
        }
      : { rappelJ1EnvoyeAt: null };

  const affectations = await prisma.sessionFormateur.findMany({
    where: {
      [trace]: null,
      ...pasDeDoublon,
      session: { statut: "planifiee", dateDebut: { gt: now, lte: plafond } },
    },
    select: {
      id: true,
      sessionId: true,
      trainerId: true,
      trainer: { select: { statut: true } },
    },
  });
  if (affectations.length === 0) return [];

  /**
   * 🔴 LE FILTRE QUI MANQUAIT (constaté en production le 2026-09-04).
   *
   * Cette sélection ne regardait QUE `SessionFormateur` et les dates. Le statut
   * de la MISSION — proposée, acceptée, refusée — n'était consulté nulle part.
   * Résultat observé sur AXI-SESS-2026-001 : proposition envoyée à 16h30
   * (« acceptez-vous d'animer cette session ? »), rappel de la veille envoyé à
   * 16h40 (« votre session de demain, voici les informations pratiques »). Dix
   * minutes d'écart, au même destinataire, qui n'avait rien accepté.
   *
   * Ce n'est pas qu'une maladresse de ton : envoyer les informations pratiques
   * d'une session à quelqu'un qui ne l'a pas acceptée lui fait croire que
   * l'affaire est conclue, et l'organisme perd le signal qui lui disait de
   * chercher quelqu'un d'autre.
   *
   * La règle : on informe quand l'accord n'est PAS requis (salarié,
   * dirigeant-formateur — cf. `accordRequis`), ou quand il a été DONNÉ. Un
   * sous-traitant silencieux ne reçoit rien tant qu'il n'a pas répondu.
   *
   * 🔴 N1 (lot S2) — « donné » couvre aussi l'accord noté HORS OUTIL : sans lui,
   * un formateur dont l'accord avait été pris au téléphone n'était jamais
   * convoqué ni rappelé. Derrière l'interrupteur `formateurs.affectation_sure` :
   * arrêté, l'accord par le lien seul, comme avant.
   */
  const statutsAccord = statutsAccordConvocation(await interrupteurAllume("affectation_sure"));
  const aAccepte = new Set(
    (
      await prisma.missionFormateur.findMany({
        where: {
          statut: { in: [...statutsAccord] },
          OR: affectations.map((a) => ({ sessionId: a.sessionId, trainerId: a.trainerId })),
        },
        select: { sessionId: true, trainerId: true },
      })
    ).map((m) => `${m.sessionId}|${m.trainerId}`),
  );

  return affectations
    .filter((a) => !accordRequis(a.trainer.statut) || aAccepte.has(`${a.sessionId}|${a.trainerId}`))
    .map((a) => ({ id: a.id }));
}

async function traiterAffectations(
  quoi: "formateur-convocation-j7" | "formateur-rappel-j1",
  affectations: Array<{ id: string }>,
  envoyer: (id: string) => Promise<boolean>,
): Promise<void> {
  let ok = 0;
  let ko = 0;
  for (const a of affectations) {
    try {
      if (await envoyer(a.id)) ok++;
      else ko++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] ${quoi}: erreur affectation ${a.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }
  console.log(
    `[formation-crons] ${quoi}: ${ok} envoyé(s), ${ko} erreur(s) (${affectations.length} candidat(s))`,
  );
}

/** Quotidien 08:05 UTC — convocation pratique J-7 du formateur. */
async function handleFormateurConvocationJ7(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] formateur-convocation-j7: stub DB, skip");
    return;
  }
  const now = new Date();
  const affectations = await affectationsAConvoquer(
    now,
    FENETRE_CONVOCATION_J7_JOURS * 24 * 60 * 60 * 1000,
    "convocationJ7EnvoyeeAt",
  );
  await traiterAffectations(
    "formateur-convocation-j7",
    affectations,
    envoyerConvocationJ7Formateur,
  );
}

/** Horaire — rappel J-1 du formateur, dans les 36 h précédant le démarrage. */
async function handleFormateurRappelJ1(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] formateur-rappel-j1: stub DB, skip");
    return;
  }
  const now = new Date();
  const affectations = await affectationsAConvoquer(
    now,
    FENETRE_RAPPEL_J1_HEURES * 60 * 60 * 1000,
    "rappelJ1EnvoyeAt",
  );
  await traiterAffectations("formateur-rappel-j1", affectations, envoyerRappelJ1Formateur);
}

// ─────────────────────────────────────────────────────────────────────────────
// Rappel de la VEILLE au STAGIAIRE — ADR 0048 §4.3
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fenêtre du rappel stagiaire de la veille : 30 h.
 *
 * Volontairement plus large que 24 h. Le cron est horaire ; à exactement 24 h,
 * une session qui démarre à 09:00 ne deviendrait candidate qu'au passage de
 * 09:45 la veille, et le message arriverait le matin même pour une séance de
 * l'après-midi — ce qui n'est plus « la veille ». 30 h garantit un passage en
 * fin de journée précédente quelle que soit l'heure de démarrage.
 */
const FENETRE_RAPPEL_J1_STAGIAIRE_HEURES = 30;

/**
 * Anti-doublon avec le rappel J-7 — DEUX HEURES, et non vingt-quatre.
 *
 * ⚠️ C'est l'arbitrage INVERSE de `DELAI_ANTI_DOUBLON_MS` (24 h) qui gouverne
 * les deux e-mails du formateur, et l'écart est délibéré.
 *
 * Côté formateur, les deux messages partagent le même bloc d'informations
 * pratiques : le second n'apporte rien, et 24 h de silence ne coûtent rien.
 * Côté stagiaire, le rappel de la veille porte quelque chose que le J-7 ne
 * porte PAS — le lien de connexion en entier. Un délai de 24 h créerait donc un
 * trou exact : une session créée moins de 24 h avant son début reçoit son
 * rappel J-7 le matin, et n'aurait jamais son lien de connexion. C'est
 * précisément le cas ordinaire dans ce dépôt (session du 31/07 créée le 31/07).
 *
 * Deux heures suffisent à ce que les deux messages ne tombent pas dans la même
 * boîte à la même minute, sans jamais fermer la porte au seul message qui dit
 * comment entrer.
 */
const DELAI_ANTI_DOUBLON_J1_STAGIAIRE_MS = 2 * 60 * 60 * 1000;

/**
 * Horaire — rappel de la veille aux STAGIAIRES d'une session qui démarre.
 *
 * 🔴 Pas de colonne d'état sur `TrainingSession`, contrairement au rappel J-7,
 * et c'est un choix motivé : l'idempotence ET la preuve sont déjà portées par
 * `email_logs`, une ligne par `jobId` posée dès l'enfilage et lue par
 * `envoyerRappelJ1`. Ajouter une colonne redirait ce que le journal dit,
 * imposerait une migration, et surtout ouvrirait la fenêtre décrite dans
 * `AGENTS.md` — le worker atterrit ~50 min AVANT l'app qui applique les
 * migrations, donc un cron horaire qui lirait une colonne fraîchement migrée
 * échouerait à chaque passage pendant cette heure-là.
 *
 * Le rattrapage est donc par la FENÊTRE (30 h) et non par l'état : chaque
 * passage horaire représente toute session encore non prévenue.
 */
async function handleRappelJ1(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] rappel-j1: stub DB, skip");
    return;
  }

  const now = new Date();
  const plafond = new Date(now.getTime() + FENETRE_RAPPEL_J1_STAGIAIRE_HEURES * 60 * 60 * 1000);
  const seuilAntiDoublon = new Date(now.getTime() - DELAI_ANTI_DOUBLON_J1_STAGIAIRE_MS);

  const sessions = await prisma.trainingSession.findMany({
    where: {
      statut: "planifiee",
      // Pas encore commencée : rappeler après coup n'informe plus personne.
      dateDebut: { gt: now, lte: plafond },
      // Jamais dans la même heure que le rappel J-7 — voir la constante.
      OR: [{ rappelJ7EnvoyeAt: null }, { rappelJ7EnvoyeAt: { lt: seuilAntiDoublon } }],
    },
    select: { id: true },
  });

  let ok = 0;
  let ko = 0;
  for (const session of sessions) {
    try {
      if (await envoyerRappelJ1(session.id)) ok++;
      else ko++;
    } catch (err) {
      ko++;
      console.error(
        `[formation-crons] rappel-j1: erreur session ${session.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // On journalise CHAQUE passage, même vide : un cron dont on ne voit que les
  // envois ne se distingue pas d'un cron qui ne tourne plus.
  console.log(
    `[formation-crons] rappel-j1: ${ok} session(s) traitée(s), ${ko} en écart ` +
      `(${sessions.length} candidate(s) sous ${FENETRE_RAPPEL_J1_STAGIAIRE_HEURES} h)`,
  );
}

/**
 * Rappels d'entretien — J-1 et H-1, deux passages par tick.
 *
 * 🔑 Import PARESSEUX du module de rappels : il touche `prisma` et la file, et
 * ce fichier est chargé par le worker au démarrage. Le charger en tête ferait
 * ouvrir une connexion pour un cron qui ne tourne peut-être jamais.
 */
async function handleRappelsEntretien(): Promise<void> {
  const { envoyerRappelsEntretien } = await import("@/server/careers/rappels-entretien");
  const passages = await envoyerRappelsEntretien();
  for (const r of passages) {
    // 🔴 On journalise CHAQUE passage, même vide. Un cron dont on ne voit que
    // les envois ne se distingue pas d'un cron qui ne tourne plus.
    const alerte = r.echecs > 0 || r.adressesIllisibles > 0 || r.plafondAtteint;
    const ligne =
      `[formation-crons] rappels-entretien ${r.moment}: ` +
      `${r.candidats} candidat(s), ${r.envoyes} envoyé(s), ${r.echecs} échec(s)` +
      (r.adressesIllisibles > 0 ? `, ${r.adressesIllisibles} adresse(s) illisible(s)` : "") +
      (r.plafondAtteint ? " — PLAFOND ATTEINT" : "");
    if (alerte) console.error(ligne);
    else console.log(ligne);
  }
}

/**
 * Quotidien — les candidatures oubliées, signalées sur Telegram.
 *
 * 🔴 CE CRON N'ÉCRIT RIEN SUR LES DOSSIERS. Il ne change aucun statut, il
 * n'envoie rien au candidat, il n'archive personne. Un « rattrapage
 * automatique » écrirait à la place du recruteur des réponses qu'il n'a pas
 * relues — et le premier refus expédié par une machine coûterait plus cher que
 * tous les oublis qu'il prétend corriger.
 *
 * 🔑 Import PARESSEUX : le module touche `prisma` et le moteur de
 * notifications, et ce fichier est chargé au démarrage du worker.
 */
async function handleCandidaturesEnSommeil(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] candidatures-en-sommeil: stub DB, skip");
    return;
  }
  const { signalerDossiersEnSommeil } = await import("@/server/careers/dossiers-en-sommeil");
  const bilan = await signalerDossiersEnSommeil(new Date());
  // On journalise même quand il n'y a rien : un cron dont on ne voit que les
  // alertes ne se distingue pas d'un cron qui ne tourne plus.
  const ligne =
    `[formation-crons] candidatures-en-sommeil: ${bilan.dossiers.length} dossier(s) — ` +
    `${bilan.parMotif.jamais_repondu} jamais répondu, ${bilan.parMotif.sans_activite} sans activité` +
    (bilan.plafondAtteint ? " — PLAFOND D'EXAMEN ATTEINT" : "");
  if (bilan.plafondAtteint) console.error(ligne);
  else console.log(ligne);
}

/**
 * Réponse automatique « poste pourvu » (décision Will 2026-09-28) — le corps et
 * sa doctrine vivent dans `server/careers/reponse-poste-pourvu.ts`. Arrêtée tant
 * que l'interrupteur de la console n'est pas mis. Import PARESSEUX.
 */
async function handleReponsePostePourvu(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const { passerReponsePostePourvu, idsBasculesAuTunnel } =
    await import("@/server/careers/reponse-poste-pourvu");
  // Candidatures SPONTANÉES à un poste commercial (Will, 2026-09-29) : invitation
  // au tunnel apporteur, jamais « poste pourvu ». Indépendant de l'interrupteur
  // de la réponse automatique : c'est le tunnel, comme `invitation-auto`.
  const { proposerAuxSpontaneesCommerciales } =
    await import("@/server/careers/proposer-reseau-auto");
  const s = await proposerAuxSpontaneesCommerciales(new Date(), await idsBasculesAuTunnel());
  if (s.proposees + s.ecartees > 0) {
    console.log(
      `[formation-crons] reseau-spontanees-commerciales: ${s.proposees} invitée(s), ${s.ecartees} écartée(s)`,
    );
  }
  const b = await passerReponsePostePourvu(new Date());
  if (!b.actif) return; // arrêt voulu : rien à dire à chaque heure
  if (b.envoyees + b.ecartees + b.echouees > 0 || b.restantes > 0) {
    console.log(
      `[formation-crons] reponse-poste-pourvu: ${b.envoyees} envoyée(s), ` +
        `${b.echouees} en échec de file, ${b.ecartees} écartée(s), ${b.restantes} restante(s)`,
    );
  }
}

/**
 * Réponses des candidats emploi reçues par e-mail (lot L3, 2026-10-07) — corps
 * et doctrine dans `features/admin-job-applications/reponses-entrantes-candidature.ts`.
 * Relevé SÉPARÉ de celui des apporteurs (file `apporteur-crons`, inchangé).
 * Import PARESSEUX. Ne lève pas : un passage suspendu le dit lui-même.
 * ÉTEINT PAR DÉFAUT : interrupteur `CANDIDATS_REPONSES_RECUES_ENABLED=true`
 * dans l'environnement du worker pour l'allumer.
 */
async function handleReponsesEntrantesCandidatures(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  // ÉTEINT PAR DÉFAUT (paquet 2) : seule la valeur exacte "true" l'allume.
  if (process.env["CANDIDATS_REPONSES_RECUES_ENABLED"] !== "true") return;
  try {
    const { passerReponsesEntrantesCandidats } =
      await import("@/features/admin-job-applications/reponses-entrantes-candidature");
    const r = await passerReponsesEntrantesCandidats();
    if (r.suspendu) return; // déjà dit par le passage lui-même (une fois, pour la config)
    const { humaines, automatiques } = r.enregistrees;
    if (humaines + automatiques + r.remises > 0 || r.erreurs > 0) {
      console.log(
        `[formation-crons] reponses-entrantes-candidatures: ${humaines} réponse(s) de ` +
          `candidat(s), ${automatiques} automatique(s), ${r.alertes} alerte(s), ` +
          `${r.remises} remise(s) au passage suivant, sur ${r.lus} message(s) lu(s)` +
          (r.erreurs > 0 ? ` — ${r.erreurs} non enregistrée(s), reprises au passage suivant` : ""),
      );
    }
  } catch (err) {
    console.error(
      "[formation-crons] reponses-entrantes-candidatures: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Liens vidéo des candidats, vérifiés chaque lundi (Will, 2026-09-28) — corps
 * et doctrine dans `server/careers/liens-surveilles.ts`. Import PARESSEUX.
 */
async function handleLiensSurveilles(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  const { surveillerLiens } = await import("@/server/careers/liens-surveilles");
  const b = await surveillerLiens(new Date());
  // Journalisé même vide : un passage qu'on ne voit jamais ne se distingue pas
  // d'un passage qui ne tourne plus.
  console.log(
    b.abstenu
      ? "[formation-crons] liens-surveilles: table absente (migration à venir), passage suivant"
      : `[formation-crons] liens-surveilles: ${b.verifies} lien(s) vérifié(s), ` +
          `${b.morts} mort(s), ${b.inverifiables} invérifiable(s)`,
  );
}

/**
 * Remise des exemplaires signés que le hook de complétion n'a pas pu servir.
 *
 * ADR 0050 — renversement assumé de la décision « bouton seul » du matin même, sur
 * accord explicite de Will. Le corps vit dans `rattrapage-transmission.ts` ; ici on
 * déclenche et on trace.
 *
 * Fail-soft : `rattraperExemplairesNonTransmis` ne lève pas, mais le `catch` reste —
 * un cron qui casse emporterait avec lui tout ce qu'il rattrape par ailleurs.
 */
async function handleExemplairesNonTransmis(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] exemplaires-non-transmis: stub DB, skip");
    return;
  }
  try {
    const { rattraperExemplairesNonTransmis, PLAFOND_PAR_PASSAGE } =
      await import("@/server/qualiopi/documents/signature/rattrapage-transmission");
    const r = await rattraperExemplairesNonTransmis();

    const motifs = Object.entries(r.motifs)
      .map(([m, n]) => `${m}=${n}`)
      .join(", ");
    console.log(
      `[formation-crons] exemplaires-non-transmis: ${r.transmises} remis, ` +
        `${r.nonTransmises} non remis${motifs === "" ? "" : ` (${motifs})`} ` +
        `sur ${r.examinees} examiné(s)` +
        // Les NUMÉROS, pas seulement le compte. « 3 remis » ne dit pas à QUI une
        // pièce contractuelle vient de partir — et c'est la première question
        // qu'on se pose en relisant ce journal le lendemain.
        (r.numerosRemis.length > 0 ? ` — ${r.numerosRemis.join(", ")}` : ""),
    );

    // 🔑 LE PLAFOND EST UN DÉBIT, PAS UNE TRONCATURE — et le journal doit le dire.
    // La sélection est un ÉTAT (`exemplaireSigneEnvoyeAt: null`), pas une fenêtre :
    // ce qui déborde d'un passage est repris au suivant, une heure plus tard. Sans
    // cette ligne, un administrateur qui lit « 25 examinés » sur un stock de 40
    // conclurait que quinze pièces ont été silencieusement abandonnées.
    if (r.examinees === PLAFOND_PAR_PASSAGE) {
      console.log(
        `[formation-crons] exemplaires-non-transmis: plafond de ${PLAFOND_PAR_PASSAGE} ` +
          "atteint — le reste est repris au passage suivant, rien n'est abandonné.",
      );
    }

    // Le stock antérieur au seuil n'est PAS un stock sain : ces exemplaires n'ont
    // réellement jamais été remis (la migration l'écrit : « ce qui est exactement
    // vrai »). La borne les écarte de l'automate, elle ne les absout pas — ils
    // restent dus, cliquables au bouton, et listés par l'alerte.
    if (r.ignoreesAvantSeuil > 0) {
      console.warn(
        `[formation-crons] exemplaires-non-transmis: ${r.ignoreesAvantSeuil} pièce(s) ` +
          "ANTÉRIEURE(S) au seuil de rattrapage — jamais transmises, hors du champ de " +
          "l'automate par décision (ADR 0050). Elles restent dues : bouton « Relancer " +
          "la remise » sur la fiche, et l'alerte `exemplaire_signe_non_transmis` les liste.",
      );
    }
  } catch (err) {
    console.error(
      "[formation-crons] exemplaires-non-transmis: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Facture du lendemain de session (2026-09-15). Le corps, ses bornes et son
 * verrou vivent dans `facture-auto-session.ts` ; ici on déclenche et on trace.
 *
 * Import paresseux : la chaîne PDF ne se charge pas au démarrage du worker.
 */
async function handleFacturesLendemain(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) {
    console.log("[formation-crons] factures-lendemain: stub DB, skip");
    return;
  }
  try {
    const { genererFacturesDuLendemain, ligneJournalBilan } =
      await import("@/server/qualiopi/financements/facture-auto-session");
    const { niveau, ligne } = ligneJournalBilan(await genererFacturesDuLendemain());
    console[niveau](ligne);
  } catch (err) {
    console.error(
      "[formation-crons] factures-lendemain: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

const HANDLERS: Record<FormationCronJobType, () => Promise<void>> = {
  "formation-crons.date-debut": handleDateDebut,
  "formation-crons.positionnement": handlePositionnement,
  "formation-crons.cloture-auto": handleClotureAuto,
  "formation-crons.attestations-auto": handleAttestationsAuto,
  "formation-crons.rappel-j7": handleRappelJ7,
  "formation-crons.satisfaction-j1": handleSatisfactionJ1,
  "formation-crons.suivi-j30": handleSuiviJ30,
  "formation-crons.relance-questionnaires": handleRelanceQuestionnaires,
  "formation-crons.enquete-entreprise-j30": handleEnqueteEntrepriseJ30,
  "formation-crons.alertes": handleAlertes,
  "formation-crons.convocation-j5": handleConvocationJ5,
  "formation-crons.liens-emargement-j0": handleLiensEmargementJ0,
  "formation-crons.demandes-contresignature": handleDemandesContresignature,
  "formation-crons.exemplaires-non-transmis": handleExemplairesNonTransmis,
  "formation-crons.factures-retard": handleFacturesRetard,
  "formation-crons.autofactures": handleAutofactures,
  "formation-crons.factures-lendemain": handleFacturesLendemain,
  "formation-crons.plans-recurrents": handlePlansRecurrents,
  "formation-crons.devis-expiration": handleDevisExpiration,
  "formation-crons.offres-fraicheur": handleOffresFraicheur,
  "formation-crons.offres-fin-annonce": handleOffresFinAnnonce,
  "formation-crons.rappels-entretien": handleRappelsEntretien,
  "formation-crons.candidatures-en-sommeil": handleCandidaturesEnSommeil,
  "formation-crons.liens-surveilles": handleLiensSurveilles,
  "formation-crons.reponse-poste-pourvu": handleReponsePostePourvu,
  "formation-crons.reponses-entrantes-candidatures": handleReponsesEntrantesCandidatures,
  "formation-crons.email-sante": handleEmailSante,
  "formation-crons.incidents-rappels": handleIncidentsRappels,
  "formation-crons.missions-formateur": handleMissionsFormateur,
  "formation-crons.moteur-missions": handleMoteurMissions,
  "formation-crons.formateur-convocation-j7": handleFormateurConvocationJ7,
  "formation-crons.formateur-rappel-j1": handleFormateurRappelJ1,
  "formation-crons.rappel-j1": handleRappelJ1,
  "formation-crons.suivi-entreprise-opco": handleSuiviEntrepriseOpco,
  "formation-crons.recueil-besoin": handleRecueilBesoin,
  "formation-crons.campagnes-formateurs": handleCampagnesFormateurs,
  "formation-crons.paiement-mission": handlePaiementMission,
  "formation-crons.communes-geo": handleCommunesGeo,
  "formation-crons.fin-collaboration": handleFinCollaboration,
  "formation-crons.invitations-formateurs": handleInvitationsFormateurs,
  "formation-crons.controle-registre-periodique": handleControleRegistrePeriodique,
  "formation-crons.registre-sous-traitants": handleRegistreSousTraitants,
  "formation-crons.restitutions-client": handleRestitutionsClient,
  "formation-crons.moyens-test-lien-j1": handleMoyensTestLienJ1,
};

/**
 * Qualiopi ind. 27 — synchronisation du registre des sous-traitants. Corps dans
 * `formateurs-independants/registre-sous-traitants/synchronisation.ts` (interrupteur lu
 * AVANT toute autre requête, idempotente, rien n'est supprimé) ; ici on déclenche et on
 * trace des compteurs, aucune donnée personnelle. Import PARESSEUX ; ne lève jamais.
 */
async function handleRegistreSousTraitants(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { synchroniserRegistre } =
      await import("@/server/qualiopi/formateurs-independants/registre-sous-traitants/synchronisation");
    const b = await synchroniserRegistre({ maintenant: new Date(), parId: null });
    if (b.etat === "coupe") return;
    const ligne =
      `[formation-crons] registre-sous-traitants (${b.etat}) : ${b.crees} entrée(s), ` +
      `${b.misAJour} mise(s) à jour dont ${b.sorties} sortie(s), ${b.erreurs} erreur(s)`;
    if (b.erreurs > 0 || b.etat === "echec") console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] registre-sous-traitants: erreur:",
      err instanceof Error ? err.name : "erreur",
    );
  }
}

/**
 * Espace client (ADR 0086, L8) — publication des restitutions. Corps dans
 * `restitution-client/publier.ts` (constante puis interrupteur lus AVANT toute autre requête,
 * une seule publication par session) ; ici on déclenche et on trace des compteurs, aucune
 * donnée personnelle. Import PARESSEUX ; ne lève jamais.
 */
async function handleRestitutionsClient(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { publierRestitutions } = await import("@/server/qualiopi/restitution-client/publier");
    const b = await publierRestitutions({ maintenant: new Date() });
    if (b.etat === "eteint") return;
    if (b.etat === "table_absente") {
      console.log("[formation-crons] restitutions-client: table absente, passage suivant");
      return;
    }
    const ligne =
      `[formation-crons] restitutions-client: ${b.publiees} session(s) publiée(s), ` +
      `${b.enAttente} en attente dont ${b.perimetresRefuses} périmètre(s) refusé(s), ` +
      `${b.erreurs} erreur(s)`;
    if (b.erreurs > 0 || b.perimetresRefuses > 0) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] restitutions-client: erreur:",
      err instanceof Error ? err.name : "erreur",
    );
  }
}

/**
 * Chantier QNC L07 — test du lien de visio la veille du début. Corps dans
 * `moyens/passage-test-lien-j1.ts` (interrupteur lu AVANT toute autre requête) ;
 * ici on déclenche et on trace des compteurs, aucune donnée personnelle. Import
 * PARESSEUX ; ne lève jamais.
 */
async function handleMoyensTestLienJ1(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const [{ passerTestLienJ1 }, { lireInterrupteurQualiopi }] = await Promise.all([
      import("@/server/qualiopi/moyens/passage-test-lien-j1"),
      import("@/server/qualiopi/socle/interrupteurs"),
    ]);
    const etat = await lireInterrupteurQualiopi("moyens");
    const b = await passerTestLienJ1(prisma as never, etat, new Date());
    if (!b.allume || b.testees === 0) return;
    const ligne =
      `[formation-crons] moyens-test-lien-j1: ${b.testees} lien(s) testé(s), ` +
      `${b.reussis} réussi(s), ${b.alertes} en alerte`;
    if (b.alertes > 0) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] moyens-test-lien-j1: erreur:",
      err instanceof Error ? err.name : "erreur",
    );
  }
}

/**
 * Lot E, M5 — recontrôle périodique du registre. Corps dans
 * `formateurs-independants/controle.ts` (interrupteur lu AVANT toute autre requête,
 * plage 8 h-19 h à Paris, plafond par passage) ; ici on déclenche et on trace des
 * compteurs, aucune donnée personnelle. Import PARESSEUX ; ne lève jamais.
 */
async function handleControleRegistrePeriodique(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const [{ passerControleRegistrePeriodique }, { sourceRegistreCommune }] = await Promise.all([
      import("@/server/qualiopi/formateurs-independants/controle"),
      import("@/server/qualiopi/formateurs-independants/source-registre"),
    ]);
    const b = await passerControleRegistrePeriodique(prisma, sourceRegistreCommune(), {
      maintenant: new Date(),
    });
    if (!b.passe) return;
    const ligne =
      `[formation-crons] controle-registre-periodique: ${b.controles} contrôle(s), ` +
      `${b.echecs} échec(s)`;
    if (b.echecs > 0) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] controle-registre-periodique: erreur:",
      err instanceof Error ? err.name : "erreur",
    );
  }
}

/**
 * Lot L-INV — invitation automatique des candidats formateurs indépendants. Corps dans
 * `formateurs-independants/invitation-formateurs.ts` ; ici on déclenche et on trace
 * (des compteurs, aucune donnée personnelle). Import PARESSEUX ; ne lève jamais.
 */
async function handleInvitationsFormateurs(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { passerInvitationsFormateurs } =
      await import("@/server/qualiopi/formateurs-independants/invitation-formateurs");
    const b = await passerInvitationsFormateurs(new Date());
    if (!b.allume || (b.invitees === 0 && b.closes === 0 && b.refus === 0)) return;
    const ligne =
      `[formation-crons] invitations-formateurs: ${b.invitees} invitation(s), ` +
      `${b.closes} clôture(s) sans suite, ${b.refus} refus` +
      (b.plafondAtteint ? " — PLAFOND DU PASSAGE ATTEINT" : "");
    if (b.plafondAtteint) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] invitations-formateurs: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * CAMP-3 — passage horaire des campagnes de relance des formateurs indépendants. Corps
 * dans `server/relances/passer-campagnes.ts` (fenêtre 8 h-19 h, interrupteurs, plafond
 * de 30, anti-doublon) ; ici on déclenche et on trace. Import PARESSEUX.
 */
async function handleCampagnesFormateurs(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { passerCampagnes } = await import("@/server/relances/passer-campagnes");
    const b = await passerCampagnes(new Date());
    if (b.horsFenetre || b.campagnesActives === 0) return;
    const ligne =
      `[formation-crons] campagnes-formateurs: ${b.campagnesActives} campagne(s) active(s), ` +
      `${b.envoyes} relance(s), ${b.gares} garée(s), écartées ${JSON.stringify(b.ecartes)}` +
      (b.plafondAtteint ? " — PLAFOND DU PASSAGE ATTEINT" : "");
    if (b.plafondAtteint) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] campagnes-formateurs: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Lot L12c — paiement par mission. Corps et doctrine dans
 * `formateurs-independants/paiement/passage-mission.ts` ; ici on déclenche et on
 * trace (aucune donnée personnelle : des compteurs). Import PARESSEUX ; le
 * passage ne lève jamais.
 */
async function handlePaiementMission(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const [{ passerPaiementsMission }, { depsPassageReelles }] = await Promise.all([
      import("@/server/qualiopi/formateurs-independants/paiement/passage-mission"),
      import("@/server/qualiopi/formateurs-independants/paiement/passage-mission-base"),
    ]);
    const b = await passerPaiementsMission(new Date(), await depsPassageReelles());
    const p = "[formation-crons] paiement-mission:";
    if (b.etat === "fait") {
      console.log(
        `${p} ${b.ecrits} relevé(s) écrit(s), ${b.dejaEcrits} déjà écrit(s), ` +
          `${b.conflits} conflit(s), ${b.complements} complément(s), ${b.erreurs} erreur(s), ` +
          `${b.enAttente} mois en attente, ${b.anomalies.length} anomalie(s)`,
      );
    } else if (b.etat === "echec") {
      console.error(`${p} échec : ${b.message}`);
    } else {
      console.log(
        `${p} ${b.etat === "coupe" ? "coupé (aucune date de bascule)" : "bloqué (M-D non fait)"}`,
      );
    }
    // Lot D2 (M22) — rappels internes, trop-perçu (F54), feuilles manquantes (F35).
    // Même interrupteur (date de bascule) ; ne lève jamais.
    const { passerSuiviMission } =
      await import("@/server/qualiopi/formateurs-independants/paiement/suivi-mission");
    const s = await passerSuiviMission(new Date());
    if (s.etat !== "coupe") console.log(`${p} suivi ${JSON.stringify(s)}`);
  } catch (err) {
    console.error(
      "[formation-crons] paiement-mission: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Lot L14 — fins de collaboration avec préavis arrivées à leur date d'effet. Corps dans
 * `formateurs-independants/fin-collaboration-service.ts` (interrupteur lu AVANT toute
 * requête) ; ici on déclenche et on trace des compteurs. Import PARESSEUX.
 */
async function handleFinCollaboration(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { cloreFinsArrivees } =
      await import("@/server/qualiopi/formateurs-independants/fin-collaboration-service");
    const b = await cloreFinsArrivees(new Date());
    if (b.etat === "coupe") return;
    const ligne =
      `[formation-crons] fin-collaboration: ${b.closes} fiche(s) close(s), ` +
      `${b.avecMissionsApres} avec une mission à la date d'effet ou après, ${b.erreurs} erreur(s)`;
    if (b.erreurs > 0 || b.avecMissionsApres > 0) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] fin-collaboration: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Lot L2c — référentiel des communes. Corps et doctrine dans
 * `formateurs-proches/communes-geo-passage.ts` ; ici on déclenche et on trace.
 * Import PARESSEUX ; le passage ne lève jamais.
 */
async function handleCommunesGeo(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { passerCommunesGeo, ligneBilanCommunesGeo } =
      await import("@/server/qualiopi/formateurs-proches/communes-geo-passage");
    const { niveau, ligne } = ligneBilanCommunesGeo(await passerCommunesGeo(new Date()));
    console[niveau](ligne);
  } catch (err) {
    console.error(
      "[formation-crons] communes-geo: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Lot OPCO A8 — envoi automatique du dossier prêt à déposer et relances de
 * l'entreprise. Corps et doctrine dans `financements/suivi-entreprise/` ; ici
 * on déclenche et on trace. Import PARESSEUX (chaîne PDF du kit).
 *
 * Deux déclencheurs UTC (06:30 et 07:30) pour tenir 08:30 À PARIS en heure
 * d'été comme d'hiver : seul celui qui tombe à 08:xx Paris travaille.
 * Garde « tables présentes » dans le corps (fenêtre app/worker ~50 min).
 */
async function handleSuiviEntrepriseOpco(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { estLHeureDuPassage, passerSuiviEntreprise } =
      await import("@/server/qualiopi/financements/suivi-entreprise/passage-quotidien");
    const now = new Date();
    if (!estLHeureDuPassage(now)) return;
    const b = await passerSuiviEntreprise(now);
    if (!b.actif) {
      console.log("[formation-crons] suivi-entreprise-opco: coupé (OPCO_SUIVI_ENTREPRISE_ENABLED)");
      return;
    }
    const ligne = b.abstenu
      ? "[formation-crons] suivi-entreprise-opco: tables absentes (migration à venir), passage suivant"
      : `[formation-crons] suivi-entreprise-opco: ${b.envoisAuto} dossier(s) envoyé(s), ` +
        `${b.relances} relance(s), ${b.echecs} échec(s), écartés ${JSON.stringify(b.ecartes)}` +
        (b.plafondAtteint ? " — PLAFOND DU PASSAGE ATTEINT" : "");
    if (b.echecs > 0 || b.plafondAtteint) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] suivi-entreprise-opco: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Chantier QNC L03 — recueil du besoin : relances et retours. Corps dans
 * `qualiopi/recueil/` ; ici on déclenche et on trace. Imports PARESSEUX.
 * Type NEUF, consommé par le seul worker : aucun décalage app/worker.
 */
async function handleRecueilBesoin(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { estLHeureDuPassage, passerRecueil } =
      await import("@/server/qualiopi/recueil/passage-quotidien");
    const now = new Date();
    if (!estLHeureDuPassage(now)) return;
    const { envoyerEmailRecueil } = await import("@/server/qualiopi/recueil/envoi-email");
    const b = await passerRecueil(envoyerEmailRecueil, now);
    if (b.examines + b.retoursTraces > 0) {
      console.log(
        `[formation-crons] recueil-besoin: ${b.examines} examiné(s), ${b.premiersEnvois} premier(s) envoi(s), ` +
          `${b.relances} relance(s), ${b.retoursTraces} retour(s) rangé(s)`,
      );
    }
  } catch (err) {
    console.error(
      "[formation-crons] recueil-besoin: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Horaire — rappels Telegram des incidents de données dont la décision CNIL
 * n'est pas renseignée. Corps et doctrine dans
 * `features/conformite-rgpd/incidents-alertes.ts`. Import PARESSEUX.
 */
async function handleIncidentsRappels(): Promise<void> {
  if (process.env["DATABASE_URL"]?.includes("stub.invalid")) return;
  try {
    const { passerRappelsIncidents } = await import("@/features/conformite-rgpd/incidents-alertes");
    const b = await passerRappelsIncidents(new Date());
    if (b.envoyes + b.echecs === 0 && !b.plafondAtteint) return;
    const ligne =
      `[formation-crons] incidents-rappels: ${b.envoyes} rappel(s) envoyé(s), ${b.echecs} échec(s)` +
      ` sur ${b.examines} incident(s) en attente de décision CNIL` +
      (b.plafondAtteint ? " — PLAFOND DU PASSAGE ATTEINT" : "");
    if (b.echecs > 0 || b.plafondAtteint) console.error(ligne);
    else console.log(ligne);
  } catch (err) {
    console.error(
      "[formation-crons] incidents-rappels: erreur:",
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Surveillance horaire de la chaîne d'envoi (audit 2026-08-16).
 *
 * Le corps vit dans `server/email/health.ts` — ici on ne fait que déclencher et
 * tracer. Fail-soft par construction : `verifierSanteEmails` ne lève pas, mais
 * le `catch` reste, parce qu'une surveillance qui casse son propre cron ferait
 * taire au passage tout ce que ce cron surveille par ailleurs.
 */
async function handleEmailSante(): Promise<void> {
  try {
    const sante = await verifierSanteEmails();

    // Le battement du webhook de rebonds accompagne CHAQUE ligne, saine ou non.
    // C'est le seul moyen de répondre à « ZeptoMail nous appelle-t-il ? » sans
    // ouvrir leur console : `JAMAIS` après un appel de test depuis leur
    // interface signifie que l'abonnement n'atteint pas la route.
    // Cf. `server/email/webhook-battement.ts`.
    // Les DEUX battements, toujours ensemble : leur ECART est le diagnostic.
    // « recu JAMAIS » = rien n atteint la route. « recu <date> + authentifie
    // JAMAIS » = ZeptoMail nous atteint et la signature est refusee. N afficher
    // que « authentifie » rendait ces deux pannes indiscernables.
    const battement =
      `webhook recu : ${sante.dernierAppelRecu ?? "JAMAIS"} · authentifie : ` +
      `${sante.dernierAppelWebhook ?? "JAMAIS"}`;

    // ⚠️ La SÉRIE accompagne chaque ligne, saine ou non — 2026-09-17. Un
    // « RAS » qui ne rapporte qu'un taux sur six heures ne distingue pas une
    // chaîne saine d'une chaîne morte depuis le week-end : c'est très
    // exactement le zéro rassurant que ce module répare ailleurs.
    const serie =
      `série : ${sante.serieEchecs.chaine} échec(s) consécutif(s) · dernier succès : ` +
      `${sante.dernierSuccesAt ?? "JAMAIS"}`;
    const ferme =
      sante.alertesResolues.length > 0
        ? ` — refermée(s) : ${sante.alertesResolues.join(", ")}`
        : "";

    if (sante.alertesLevees.length === 0) {
      console.log(
        `[formation-crons] email-sante: RAS (${sante.echecsRecents} échec(s) récent(s), ` +
          `${sante.bloquesEnFile} en attente, ${serie}) — ${battement}${ferme}`,
      );
      return;
    }
    console.error(
      `[formation-crons] email-sante: ${sante.alertesLevees.join(", ")} — ` +
        `${sante.echecsRecents} échec(s), ${sante.bloquesEnFile} bloqué(s), ${serie} — ${battement}`,
    );
  } catch (e) {
    console.error(
      "[formation-crons] email-sante: surveillance en échec :",
      e instanceof Error ? e.message : String(e),
    );
  }
}

/** Logique de dispatch pure (exportée pour les tests). */
export async function formationCronsHandler(data: FormationCronJobData): Promise<void> {
  const handler = HANDLERS[data.type];
  if (!handler) {
    console.warn(`[formation-crons-worker] unknown job type: ${data.type}`);
    return;
  }
  await handler();
}

export function startFormationCronsWorker(): Worker<FormationCronJobData> {
  const worker = new Worker<FormationCronJobData>(
    "formation-crons",
    async (job) => {
      await formationCronsHandler(job.data);
    },
    {
      connection: getBullConnectionOrThrow(),
      concurrency: 1,
      lockDuration: 120_000,
      removeOnComplete: { count: 1000 },
      removeOnFail: { count: 5000 },
    },
  );

  worker.on("ready", () => console.log("[formation-crons-worker] ready"));
  worker.on("failed", (job, err) => {
    console.error(`[formation-crons-worker] failed type=${job?.data?.type ?? "?"}: ${err.message}`);
    captureWorkerError("formation-crons", "formation-crons", job, err);
  });

  return worker;
}
