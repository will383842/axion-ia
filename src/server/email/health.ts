/**
 * Surveillance de la chaîne d'envoi (audit du 2026-08-16).
 *
 * ## Pourquoi ce module n'existait pas, et ce que ça coûtait
 *
 * Trois canaux de remontée d'erreur, trois impasses :
 *
 *   1. **Sentry** — `captureWorkerError()` détecte lui-même que
 *      `@sentry/nextjs` n'expose pas `captureException` hors du bundle Next
 *      (constat du 2026-07-21 inscrit dans `sentry-worker.ts`, correctif jamais
 *      appliqué). Aucune erreur worker n'a jamais atteint Sentry.
 *   2. **La base** — `email_logs` était écrite depuis toujours, et RIEN ne la
 *      lisait pour y chercher des échecs. `content-monitoring-worker` surveille
 *      les jobs de contenu, pas les e-mails.
 *   3. **Redis** — le `on("error")` de la connexion BullMQ ne journalise
 *      qu'en dehors de la production.
 *
 * Résultat : un mot de passe SMTP expiré coupait 100 % des envois, et le seul
 * moyen de l'apprendre était d'ouvrir une page de console et de remarquer un
 * silence. Sur une chaîne qui porte convocations, attestations et
 * questionnaires — les indicateurs Qualiopi 4, 9, 11, 30 et 32 — c'est le
 * défaut le plus coûteux du système.
 *
 * ## Deux symptômes distincts, deux alertes distinctes
 *
 * - `emails_en_echec` : les envois PARTENT et sont REFUSÉS. Relais injoignable,
 *   authentification rejetée, quota dépassé.
 * - `emails_echecs_consecutifs` : les envois échouent EN SÉRIE, sans un seul
 *   succès entre eux. Ajouté le 2026-09-17, après 43 heures de panne dont
 *   personne n'a été averti. C'est le seul des trois qui ne dépende pas du
 *   volume : `emails_en_echec` ci-dessus compte un taux (3 échecs / 6 h) et
 *   reste donc muet sous 0,5 échec par heure, quelle que soit la durée de la
 *   panne.
 * - `emails_bloques_en_file` : les envois ne partent même pas. Des lignes
 *   restent `pending` bien après leur enfilage — worker mort, file non
 *   consommée. C'est le symptôme qu'aucun compteur ne pouvait montrer avant que
 *   `pending` ne soit réellement écrit (cf. `email-log.ts`).
 *
 * ## 🔴 Une alerte sur l'e-mail ne doit pas dépendre de l'e-mail
 *
 * `notifierAlerteInterne()` n'est volontairement PAS appelé ici : il enfile un
 * e-mail. Prévenir d'une panne d'e-mail par un e-mail, c'est écrire au
 * destinataire qu'on ne peut pas le joindre. On emprunte donc deux canaux hors
 * bande : l'alerte console (`AlerteSysteme`, visible sur /qualiopi/a-traiter) et
 * Telegram via la catégorie `MONITORING_ALERT`.
 */

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { normaliserCibleId } from "@/lib/alertes/cible-id";
import {
  CIBLE_LOT_REPONSES,
  estIssueInconnue,
  LOT_PAR_PASSAGE,
  CONSIGNE_VERIFIER_ZEPTOMAIL,
  MENTION_ALERTE_ECARTEE,
  MOTIF_MANUEL_JAMAIS_PARTI,
  MOTIF_MANUEL_TROP_ANCIEN,
  PREFIXE_ISSUE_INCONNUE,
} from "@/lib/email/reponse-manuelle-etat";
import {
  AGE_APPROUVE_ABANDONNE_MIN,
  FileInjoignable,
  MOTIF_CONSTAT_TACHE_ABSENTE,
  MOTIF_ORPHELIN_CLOS,
  cleTacheOutbox,
  trancherApprouveAncien,
  type EtatTacheOutbox,
} from "./outbox-en-cours";
import { marquerAnnule } from "./email-log";
import { BOUNCE_TYPE_LEVE } from "./domaine-d-envoi";
import { CLE_DERNIER_REBOND, fermerRebondsDursRegles } from "./fermeture-alertes-rebonds";
import { hashEmailForLookup } from "@/lib/security/email-hash";
import { cibleIdAlerteDepuisEmpreinte } from "@/server/rgpd/constantes";
import type { EmailManuelSignale, ReponseSignalee } from "./veille-reponses-en-cours";
import { capturerException, capturerMessage } from "@/lib/observability/sentry-capture";
import { clausesMotifDouteux, horsIssueDouteuse } from "./motif-issue-inconnue";
import { masquerLienSignaturePayload } from "./masquer-lien-signature-payload";
import {
  lireDernierAppelRecu,
  lireDernierAppelWebhook,
  lireDernierRefus,
} from "./webhook-battement";
import { redactEmail } from "@/lib/pii-redaction";
import {
  creerOuActualiser,
  creerOuDedup,
  resoudreAlertesParCode,
} from "@/server/qualiopi/alertes/alertes-service";
import { notify } from "@/server/notifications";
import {
  analyserSerie,
  doitAlerterSerie,
  resumeSerie,
  whereEchecsDeLaSerie,
  SERIE_VIDE,
  type SerieEchecs,
} from "./serie-echecs";
import { EmailLogStatus } from "../../../prisma/generated/client";
import type { Prisma } from "../../../prisma/generated/client";

function estStub(): boolean {
  return process.env["DATABASE_URL"]?.includes("stub.invalid") === true;
}

/**
 * Fenêtre d'observation des échecs. Six heures : assez large pour qu'une panne
 * réelle dépasse le seuil, assez courte pour qu'une alerte résolue hier ne
 * ressuscite pas aujourd'hui.
 */
export const FENETRE_ECHECS_H = 6;

/**
 * Seuil d'échecs sur la fenêtre. Trois et non un : un rebond isolé sur une
 * adresse morte est un incident de destinataire, pas de chaîne. Trois échecs en
 * six heures, sur une prod qui envoie ~4 e-mails par jour, ne peut pas être du
 * bruit.
 */
export const SEUIL_ECHECS = 3;

/**
 * Combien de lignes d'échec on relit au plus pour reconstituer la série.
 *
 * ⚠️ LIMITE DÉCLARÉE : au-delà, `serieEchecs.total` et `serieEchecs.depuis`
 * SOUS-ESTIMENT (on lit les plus récentes). La DÉCISION, elle, n'en dépend
 * pas — elle se prend à 3. Deux cents échecs consécutifs représentent des
 * semaines de panne sur cette production ; l'alerte sera tombée depuis
 * longtemps.
 */
export const PLAFOND_LECTURE_SERIE = 200;

/**
 * Fraîcheur EXIGÉE du succès qui referme l'alerte de série.
 *
 * 🔴 Défaut relevé en relecture (2026-09-17) : la première version refermait sur
 * « plus aucun échec dans la série » + « un succès existe quelque part dans
 * l'histoire ». Ce n'est pas une preuve de rétablissement, et le renvoi en lot
 * de cette même PR le démontrait : il repasse les lignes en `pending`, la série
 * tombe à zéro, et l'alerte CRITIQUE se refermait **relais toujours mort**.
 *
 * Six heures : un succès doit avoir eu lieu RÉCEMMENT. Une période sans trafic
 * ne referme donc rien — c'est le bon côté du marché, l'absence de mesure n'est
 * pas un rétablissement.
 */
export const FENETRE_RETABLISSEMENT_H = 6;

/**
 * La chaîne est-elle DÉMONTRABLEMENT rétablie ?
 *
 * Fonction pure, isolée pour être éprouvée sur des valeurs — la première version
 * de cette condition vivait en ligne dans un `else if`, et ses deux fautes y
 * étaient invisibles :
 *
 * 🔴 **(a) elle lisait `total`, pas `chaine`.** Une seule adresse morte dans la
 * série empêchait donc la fermeture, et l'alerte CRITIQUE « plus rien ne part »
 * restait ouverte après réparation — le faux critique du 07→09/09 que
 * `AGE_BLOCAGE_MIN` raconte plus haut, refait à l'identique dix jours plus tard.
 * Le déclenchement lit `chaine` ; la fermeture doit lire la même grandeur, sinon
 * les deux portes ne donnent pas sur la même pièce.
 *
 * 🔴 **(b) elle acceptait n'importe quel succès de l'histoire.** « Aucun échec
 * dans la série » + « un `sent` existe quelque part » n'est pas un
 * rétablissement : le renvoi en lot de cette même PR repasse les lignes en
 * `pending`, la série tombe à zéro, et l'alerte se refermait **relais toujours
 * mort**. Le succès doit être RÉCENT.
 *
 * ⚠️ Une période sans aucun trafic ne referme rien, et c'est voulu : l'absence
 * de mesure n'est pas une bonne nouvelle.
 */
export function retablissementProuve(
  serie: SerieEchecs,
  dernierSucces: Date | null,
  maintenant: Date,
): boolean {
  if (serie.chaine > 0) return false;
  if (dernierSucces === null) return false;
  const age = maintenant.getTime() - dernierSucces.getTime();
  return age >= 0 && age <= FENETRE_RETABLISSEMENT_H * 3600_000;
}

/**
 * Condition « cet échec appartient à la série en cours », isolée pour être
 * éprouvée sur des lignes plutôt que sur sa forme.
 *
 * La série, ce sont les échecs postérieurs au dernier envoi RÉUSSI. Deux
 * branches, parce que `failedAt` n'est pas garanti sur les lignes anciennes :
 * on retombe alors sur `createdAt`, plutôt que de les laisser disparaître de la
 * série — un échec qu'on ne compte pas est un échec qui n'alerte pas.
 *
 * `dernierSucces === null` (aucun envoi réussi de toute l'histoire, ou base
 * fraîche) : aucune borne basse, tous les échecs appartiennent à la série.
 *
 * ⚠️ Elle VIT dans `serie-echecs.ts` et n'est que ré-exportée ici. Motif
 * mesuré : l'écran `emails-envoyes` a besoin de la même borne, et l'importer
 * depuis CE module tirait `@/server/notifications` — donc `next-auth`, donc
 * `next/server` — dans un test d'écran qui n'en a que faire. La collecte
 * échouait avant le premier test. Une condition partagée doit vivre dans le
 * module PUR, pas dans celui qui parle à Telegram.
 */
// ⚠️ IMPORTÉE ci-dessus ET ré-exportée ici. `export { X } from "…"` seul ne
// lie PAS le nom dans le module : la sonde a compilé, et `whereEchecsDeLaSerie`
// y était `undefined` à l'exécution — donc un `TypeError` avalé par le
// fail-soft, donc dix-huit tests qui rendaient « je n'ai rien pu mesurer » au
// lieu de leur mesure. Le contre-témoin `mesureIndisponible` a attrapé la faute.
export { whereEchecsDeLaSerie };

/**
 * Âge à partir duquel une ligne `pending` est anormale — compté depuis son
 * ÉCHÉANCE, jamais depuis sa création. Le worker prend un job en quelques
 * secondes ; quinze minutes couvrent largement un redéploiement et une reprise
 * de file.
 *
 * 🔴 2026-09-09 — LE FAUX POSITIF QUE CE FICHIER AVAIT LUI-MÊME ANNONCÉ.
 *
 * Cette place portait l'avertissement : « Les envois différés volontairement
 * (`delayMs`) au-delà de cette fenêtre déclencheraient un faux positif. Aucun
 * appelant n'en pose aujourd'hui de plus long ; si cela change, il faudra
 * porter la date d'échéance sur la ligne. »
 *
 * Les relances apporteur (`relances-lead-apporteur.ts`) ont ensuite posé des
 * envois à **J+2 et J+7**. L'hypothèse est tombée, la consigne n'a pas été
 * suivie, et le compteur s'est mis à lire « la file n'est pas consommée » sur
 * quatre envois qui attendaient sagement leur date.
 *
 * Le coût n'est pas théorique : une alerte CRITIQUE est restée ouverte du 07/09
 * au 09/09 en annonçant « AUCUN e-mail ne part — convocations comprises »,
 * pendant que 137 e-mails partaient sans un seul échec. Une alerte critique qui
 * ment est pire qu'une alerte absente : elle apprend à ne plus lire les
 * critiques.
 *
 * 🔑 Une constante de seuil ne protège de rien si la GRANDEUR qu'elle borne
 * n'est pas la bonne. Ici le seuil était juste et la grandeur fausse.
 */
export const AGE_BLOCAGE_MIN = 15;

/**
 * Condition « cet envoi est réellement bloqué », isolée pour être éprouvée.
 *
 * Elle vit hors de la requête parce qu'une condition noyée dans un `count()`
 * ne se teste qu'à travers un mock qui ne regarde pas ce qu'elle dit — c'est
 * exactement ainsi que la précédente a pu être fausse pendant deux jours sans
 * qu'un seul test ne rougisse.
 *
 * Deux branches, et les deux comptent :
 *   - `dueAt` posée (toute ligne écrite depuis le 2026-09-09) → on borne sur
 *     l'échéance. Un envoi différé à J+7 n'est en retard qu'à J+7 + 15 min ;
 *   - `dueAt` absente (lignes antérieures au champ) → on retombe sur
 *     `createdAt`, c'est-à-dire sur le comportement d'avant. Ne rien compter
 *     dans ce cas rendrait la surveillance AVEUGLE sur l'historique, ce qui
 *     échangerait un faux positif contre un faux négatif — le mauvais côté du
 *     marché quand l'enjeu est « aucune convocation ne part ».
 *
 * W1-S6 — un envoi d'issue inconnue reste « en attente » sans que la file soit en cause : il est
 * écarté ici et signalé à part (`whereIssueInconnue`). Les renvois de la console effacent l'ancien
 * motif : une ligne remise en file est de nouveau surveillée. ⚠️ En SQL, `error <> motif`
 * écarterait aussi les lignes sans motif : d'où les deux branches.
 */
export function whereEnvoisBloques(avant: Date): {
  status: typeof EmailLogStatus.pending;
  OR: [{ dueAt: { lt: Date } }, { dueAt: null; createdAt: { lt: Date } }];
  AND: Prisma.EmailLogWhereInput[];
} {
  return {
    status: EmailLogStatus.pending,
    OR: [{ dueAt: { lt: avant } }, { dueAt: null, createdAt: { lt: avant } }],
    AND: [horsIssueDouteuse()],
  };
}

/** Au-delà de ce délai après l'échéance, l'alerte « issue inconnue » n'est plus relancée. */
export const FENETRE_ISSUE_INCONNUE_J = 7;

/**
 * W1-S6 — lignes laissées « en attente » par un envoi d'issue inconnue. Elles ne sont PAS closes en
 * « échec » : `dejaEnvoye` et `dejaTente` ignorent les échecs, les tâches planifiées renverraient.
 */
export function whereIssueInconnue(depuis: Date): Prisma.EmailLogWhereInput {
  return {
    status: EmailLogStatus.pending,
    OR: [{ dueAt: { gte: depuis } }, { dueAt: null, createdAt: { gte: depuis } }],
    // Marqueur, et motifs écrits avant lui : la même liste que la console.
    AND: [{ OR: clausesMotifDouteux() }],
  };
}

/**
 * Fenêtre d'observation des rebonds. Vingt-quatre heures et non six : un rebond
 * n'arrive pas au moment de l'envoi mais quand le serveur destinataire répond,
 * ce qui peut prendre plusieurs heures (rebond « différé » puis « dur »).
 */
export const FENETRE_REBONDS_H = 24;

/**
 * Un seul rebond suffit à alerter, là où il faut trois échecs.
 *
 * Ce n'est pas une incohérence : un échec d'envoi est souvent transitoire et se
 * rattrape au réessai, alors qu'un rebond DUR est définitif — le message
 * n'arrivera jamais, et sur cette chaîne il peut s'agir d'une convocation ou
 * d'une confirmation de rendez-vous. Le destinataire, lui, ne saura rien.
 */
export const SEUIL_REBONDS = 1;

/** Un « approuvé » sans envoi au-delà de ce délai est un tombeau (lot 3). Définie dans `outbox-en-cours.ts` (OUT-1). */
export { AGE_APPROUVE_ABANDONNE_MIN };

export interface SanteEmails {
  /** Lignes de corbeille remises en attente parce que bloquées en « approuvé » (lot 3). */
  approuvesRemisEnAttente: number;
  /** OUT-1 : « approuvé » anciens dont l'issue d'envoi est inconnue (laissés tels quels). */
  approuvesEnvoiIncertain: number;
  echecsRecents: number;
  bloquesEnFile: number;
  /** W1-S6 : envois abandonnés à la durée maximale, issue à vérifier. */
  issuesInconnues: number;
  /**
   * Rebonds enregistrés sur la fenêtre. Distinct de `echecsRecents` : un échec
   * est un envoi REFUSÉ par notre relais, un rebond est un message ACCEPTÉ par
   * le relais puis refusé par le serveur destinataire. Le second est invisible
   * du worker — il n'arrive que par le webhook ZeptoMail.
   */
  rebondsRecents: number;
  /**
   * 🔑 Vrai quand AUCUN rebond ne peut être enregistré, faute de
   * `ZEPTOMAIL_WEBHOOK_KEY`.
   *
   * Ajouté le 2026-08-31. `rebondsRecents` valait alors 0 sur 141 e-mails
   * envoyés depuis le 2026-07-21 — et ce zéro n'était pas une mesure : la route
   * `/api/zeptomail/webhook` sort en `skipped: not_configured` avant de lire
   * quoi que ce soit, donc le statut `bounced` est structurellement
   * inatteignable. Un rebond dur sur l'adresse d'un prospect était strictement
   * invisible.
   *
   * ⚠️ Quand ce drapeau est levé, `rebondsRecents` **ne veut rien dire** —
   * même contrat que `mesureIndisponible` pour les deux autres compteurs.
   */
  detectionRebondsDebranchee: boolean;
  /**
   * 🔑 Date ISO du dernier appel AUTHENTIFIÉ reçu sur
   * `/api/zeptomail/webhook`, ou `null` si aucun n'a jamais été vu.
   *
   * Ajouté le 2026-09-01. `detectionRebondsDebranchee` ne couvre qu'un cas : la
   * clé absente. Or la clé EST posée en production (un POST non signé rend 401,
   * pas le 200 muet du cas non configuré) — et pourtant rien ne prouvait que
   * ZeptoMail appelle. Une clé posée côté NOUS ne dit rien de l'abonnement
   * côté EUX : si le webhook n'a jamais été enregistré dans leur console, la
   * route reste armée, correcte, et jamais appelée. `rebondsRecents` vaudrait
   * alors 0 pour toujours, avec `detectionRebondsDebranchee` à faux : le rendu
   * exact d'une chaîne saine.
   *
   * ⚠️ `null` ne lève AUCUNE alerte, et c'est voulu : ZeptoMail n'appelle que
   * sur événement, donc le silence est le comportement normal d'un parc dont
   * rien ne rebondit. Alerter dessus serait crier au loup, et le discrédit
   * emporterait les alertes qui, elles, disent vrai. On expose la valeur, on ne
   * la juge pas — cf. `server/email/webhook-battement.ts`, qui explique comment
   * obtenir une réponse définitive en trente secondes.
   */
  dernierAppelWebhook: string | null;
  /**
   * 🔑 Date ISO du dernier appel RECU sur la route, **authentifie ou non**, ou
   * `null` si aucun n'a jamais ete vu.
   *
   * Ajoute le 2026-09-07. `dernierAppelWebhook` ne se pose qu'apres une
   * signature valide ; comme la route rend `200` sur signature invalide (pour
   * que ZeptoMail puisse creer le webhook), un appel refuse etait totalement
   * invisible. Les deux pannes rendaient donc le meme `JAMAIS` :
   *
   *   `dernierAppelRecu` null      -> rien n'atteint la route (abonnement absent
   *                                   ou URL fausse cote ZeptoMail).
   *   `dernierAppelRecu` date +
   *   `dernierAppelWebhook` null   -> ils nous atteignent, la signature est
   *                                   refusee : cle desynchronisee.
   *
   * ⚠️ Comme son voisin, ce champ ne leve AUCUNE alerte : ZeptoMail n'appelle
   * que sur evenement, donc le silence est le comportement normal d'un parc
   * dont rien ne rebondit. On expose la valeur, on ne la juge pas.
   */
  dernierAppelRecu: string | null;
  /**
   * 🔑 La SÉRIE d'échecs en cours — échecs consécutifs depuis le dernier envoi
   * réussi. Ajouté le 2026-09-17 après 43 heures de panne muette.
   *
   * Indépendante du volume, là où `echecsRecents` est un taux sur six heures :
   * une chaîne morte un week-end calme ne produit jamais 3 échecs dans une même
   * fenêtre, et produit toujours 3 échecs d'affilée.
   *
   * ⚠️ Ne veut rien dire quand `mesureIndisponible` est levé, comme les autres
   * compteurs.
   */
  serieEchecs: SerieEchecs;
  /**
   * Date ISO du dernier envoi RÉUSSI, ou `null` si aucun n'a jamais abouti.
   *
   * C'est la preuve positive sur laquelle la série se referme : sans un succès
   * postérieur, on ne prétend pas que la chaîne est rétablie.
   */
  dernierSuccesAt: string | null;
  /** Codes d'alerte que ce passage a REFERMÉS parce que les envois sont repartis. */
  alertesResolues: string[];
  /**
   * Combien d'accusés de notification ont été RELÂCHÉS parce que la chaîne était
   * en panne au moment où ils ont été posés.
   *
   * 🔑 `notifiedAt` veut dire « quelqu'un a été poussé ». Pendant une panne
   * d'envoi, il ne veut plus rien dire : l'e-mail a été accepté par la file et
   * refusé par le relais. Le laisser posé condamne l'alerte au silence
   * définitif, puisque `notifierAlertesGroupees` n'examine que `notifiedAt: null`.
   */
  notificationsRelachees: number;
  alertesLevees: string[];
  /**
   * 🔑 « Je n'ai rien pu regarder » ≠ « rien ne va mal ».
   *
   * Sans ce champ, un zéro était **indistinguable** d'une chaîne saine : un
   * échec de lecture du journal rendait `{ 0, 0, [] }`, c'est-à-dire le rendu
   * exact d'un système en parfait état. Un compteur à zéro n'est une bonne
   * nouvelle que si l'on sait qu'il a compté.
   *
   * ⚠️ Les deux compteurs ci-dessus **ne veulent rien dire** quand ce drapeau
   * est levé — ils n'ont jamais été renseignés.
   */
  mesureIndisponible: boolean;
  /** Réponses écrites à la main dont un job existe depuis plus d'une heure (W1-S2). */
  reponsesEnFileDepuisTrop: number;
  /** Réponses sans job passées en « issue inconnue » par la veille (W1-S2). */
  reponsesPerduesCloses: number;
  /** La veille n'a pas pu lire la file (ou a échoué) : rien n'a été changé (W1-S2). */
  reponsesMesureImpossible: boolean;
  /** Configuration Redis lue par la veille ; `null` : illisible (W1-S2). */
  redisConfig: { politique: string; aof: boolean } | null;
}

/**
 * Balaie le journal et lève les alertes qui s'imposent.
 *
 * Fail-soft de bout en bout : une surveillance qui casse le cron qui la porte
 * ferait taire, en plus d'elle-même, tout ce que ce cron surveille par ailleurs.
 */
export async function verifierSanteEmails(maintenant: Date = new Date()): Promise<SanteEmails> {
  const resultat: SanteEmails = {
    approuvesRemisEnAttente: 0,
    approuvesEnvoiIncertain: 0,
    echecsRecents: 0,
    bloquesEnFile: 0,
    issuesInconnues: 0,
    rebondsRecents: 0,
    // Le seul écrivain du statut `bounced` est `/api/zeptomail/webhook`, et il
    // sort en `skipped: not_configured` sans cette clé. Pas de clé = pas de
    // rebond possible, jamais.
    detectionRebondsDebranchee: !process.env["ZEPTOMAIL_WEBHOOK_KEY"]?.trim(),
    dernierAppelWebhook: null,
    dernierAppelRecu: null,
    serieEchecs: SERIE_VIDE,
    dernierSuccesAt: null,
    alertesResolues: [],
    notificationsRelachees: 0,
    alertesLevees: [],
    mesureIndisponible: false,
    reponsesEnFileDepuisTrop: 0,
    reponsesPerduesCloses: 0,
    reponsesMesureImpossible: false,
    redisConfig: null,
  };
  if (estStub()) return resultat;

  // Lu AVANT la base, et délibérément : le battement vit dans Redis, donc il
  // reste lisible quand Postgres est en panne — c'est-à-dire dans le chemin où
  // les trois compteurs ci-dessous ne veulent plus rien dire. Fail-soft de bout
  // en bout : la fonction rend `null` plutôt que de lever.
  const [authentifie, recu, refus] = await Promise.all([
    lireDernierAppelWebhook(),
    lireDernierAppelRecu(),
    lireDernierRefus(),
  ]);
  resultat.dernierAppelWebhook = authentifie;
  resultat.dernierAppelRecu = recu;

  const depuis = new Date(maintenant.getTime() - FENETRE_ECHECS_H * 3600_000);
  const avant = new Date(maintenant.getTime() - AGE_BLOCAGE_MIN * 60_000);
  const depuisInconnues = new Date(maintenant.getTime() - FENETRE_ISSUE_INCONNUE_J * 24 * 3600_000);
  const depuisRebonds = new Date(maintenant.getTime() - FENETRE_REBONDS_H * 3600_000);

  // Depuis quand l'absence de rejet prouve quelque chose : le dernier appel signé refusé (des
  // rejets ont pu se perdre avant). `null` : jamais, faute d'appel authentifié connu.
  const silenceDepuis = authentifie === null || refus === undefined ? null : new Date(refus ?? 0);

  let dernierSuccesDate: Date | null = null;

  try {
    const [echecsRecents, bloquesEnFile, rebondsRecents, dernierSucces, inconnues] =
      await Promise.all([
        prisma.emailLog.count({
          where: { status: EmailLogStatus.failed, failedAt: { gte: depuis } },
        }),
        prisma.emailLog.count({ where: whereEnvoisBloques(avant) }),
        // Fenêtre volontairement plus large que celle des échecs : un rebond
        // remonte quand le serveur destinataire répond, parfois des heures après
        // l'acceptation par le relais.
        prisma.emailLog.count({
          where: { status: EmailLogStatus.bounced, bouncedAt: { gte: depuisRebonds } },
        }),
        // Le dernier envoi RÉUSSI. C'est lui qui borne la série ET qui prouve le
        // rétablissement : sans succès postérieur, on ne referme rien.
        prisma.emailLog.findFirst({
          where: { status: EmailLogStatus.sent, sentAt: { not: null } },
          orderBy: { sentAt: "desc" },
          select: { sentAt: true },
        }),
        prisma.emailLog.count({ where: whereIssueInconnue(depuisInconnues) }),
      ]);
    resultat.echecsRecents = echecsRecents;
    resultat.bloquesEnFile = bloquesEnFile;
    resultat.rebondsRecents = rebondsRecents;
    resultat.issuesInconnues = inconnues;

    const dernierSuccesAt = dernierSucces?.sentAt ?? null;
    dernierSuccesDate = dernierSuccesAt;
    resultat.dernierSuccesAt = dernierSuccesAt?.toISOString() ?? null;

    // Deuxième temps, et non un quatrième membre du `Promise.all` : la borne de
    // cette lecture est le résultat de la précédente.
    const lignes = await prisma.emailLog.findMany({
      where: whereEchecsDeLaSerie(dernierSuccesAt),
      orderBy: { failedAt: "desc" },
      take: PLAFOND_LECTURE_SERIE,
      select: { recipient: true, template: true, error: true, failedAt: true, createdAt: true },
    });
    resultat.serieEchecs = analyserSerie(lignes);
  } catch (e) {
    // 🔴 2026-08-25 — CE CHEMIN RENDAIT UN ZÉRO QUI AVAIT L'AIR SAIN.
    //
    // Il sortait sur `console.error` puis rendait `{ echecsRecents: 0,
    // bloquesEnFile: 0, alertesLevees: [] }` — c'est-à-dire **exactement** ce
    // que rend une chaîne en parfait état. Aucun consommateur ne pouvait
    // distinguer « rien ne va mal » de « je n'ai rien pu regarder ».
    //
    // Le *fail-soft* est juste, et il reste : une surveillance qui casse le cron
    // qui la porte ferait taire tout ce que ce cron surveille par ailleurs. Mais
    // ne pas lever d'exception n'oblige pas à rendre un résultat rassurant.
    // C'est le piège que ce dépôt nomme « les journaux muets = succès », sur le
    // module même dont l'en-tête raconte qu'un mot de passe SMTP expiré avait
    // coupé 100 % des envois en silence.
    //
    // 🔑 On lève donc l'alerte par les DEUX canaux hors bande. Le canal console
    // passe par la base — celle-là même qui vient d'échouer — et il échouera
    // probablement ; `leverAlerte` l'isole déjà. **Telegram, lui, ne dépend pas
    // de la base** : c'est le seul chemin qui reste debout quand Postgres tombe,
    // et c'est précisément le cas qu'on veut couvrir.
    const detail = e instanceof Error ? e.message : String(e);
    resultat.mesureIndisponible = true;
    await leverAlerte(
      "emails_sante_non_mesurable",
      "La surveillance des e-mails n'a rien pu mesurer",
      `La lecture du journal d'envois a échoué : ${detail}. Tant que dure cette panne, ` +
        `l'absence d'alerte « e-mails en échec » ou « e-mails bloqués » ne prouve RIEN — ` +
        `la chaîne peut être rompue sans que personne ne l'apprenne. Vérifier Postgres.`,
      0,
    );
    resultat.alertesLevees.push("emails_sante_non_mesurable");
    return resultat;
  }

  // ── La SÉRIE, et le retour à la normale ────────────────────────────────────
  //
  // 🔴 2026-09-17 — les deux moitiés du défaut qui a coûté 43 heures.
  //
  // (1) LA CAUSE DU SILENCE, mesurée : une alerte levée puis jamais refermée
  //     dé-duplique TOUTES les suivantes — `creerOuDedup` rend `null` sur une
  //     alerte ouverte de même code, sans rien écrire. Le premier incident de
  //     l'histoire du système consommait le signal pour toujours, et le titre
  //     affiché restait figé sur le compte de son premier passage. On rafraîchit
  //     donc l'alerte ouverte (`creerOuActualiser`) et on la referme sur preuve
  //     positive, ici même.
  //     ⚠️ Ce n'est PAS le seuil qui était en cause : 19 échecs sur 43 h
  //     atteignent bien 3 dans une fenêtre de 6 h. Mesuré dans
  //     `serie-echecs.spec.ts`, contre la mauvaise piste.
  // (2) Le critère de TAUX ci-dessous mesure quand même le trafic autant que la
  //     panne : il lui faut 0,5 échec par heure pour se lever. Une chaîne morte
  //     un week-end calme n'y arrive jamais. La série, elle, ne dépend de rien
  //     d'autre que d'elle-même.
  if (doitAlerterSerie(resultat.serieEchecs)) {
    const s = resultat.serieEchecs;
    const titre =
      `${s.chaine} envois d'e-mails échouent d'affilée — plus rien ne part` +
      (s.destinatairesDistincts > 1 ? ` (${s.destinatairesDistincts} destinataires)` : "");
    const message =
      `${resumeSerie(s, maintenant)} ` +
      `Aucun envoi n'a abouti depuis ${
        resultat.dernierSuccesAt
          ? `le ${new Date(resultat.dernierSuccesAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris" })}`
          : "toujours (aucun succès au journal)"
      }. ` +
      (s.motif ? `Motif rendu par le relais : « ${s.motif} ». ` : "") +
      `Vérifier en priorité les identifiants du relais (SMTP_USER / SMTP_PASS côté Coolify), ` +
      `puis le quota du compte. Une fois réparé : console → E-mails envoyés, bandeau rouge → ` +
      `« Renvoyer les envois en échec » remet à la poste ce qui est resté à quai.`;
    await leverAlerte("emails_echecs_consecutifs", titre, message, s.chaine, {
      total: s.total,
      chaine: s.chaine,
      destinataire: s.destinataire,
      destinatairesDistincts: s.destinatairesDistincts,
      depuis: s.depuis?.toISOString() ?? null,
      motif: s.motif,
    });
    resultat.alertesLevees.push("emails_echecs_consecutifs");

    // 🔴 L'ACCUSÉ DE NOTIFICATION CONSOMMÉ PAR UN E-MAIL QUI N'EST JAMAIS PARTI.
    //
    // Mesuré en production le 2026-09-17 : une alerte du 16/09 portait
    // `notified_at = 17/09 07:00`, et l'e-mail `qualiopi-alerte-interne`
    // correspondant était en `failed` au même horodatage. `enqueueEmail` avait
    // réussi (Redis vivant, seul SMTP mort), donc `notifierAlertesGroupees`
    // n'avait pas relâché son claim — et sa sélection exigeant
    // `notifiedAt: null`, l'alerte n'aurait JAMAIS été re-notifiée, même après
    // réparation.
    //
    // Tant que la chaîne est en panne, AUCUN accusé de notification par e-mail
    // ne vaut : on les relâche tous. Les alertes redeviendront candidates dès que
    // la chaîne repartira — c'est-à-dire au moment précis où la notification peut
    // enfin arriver.
    resultat.notificationsRelachees = await relacherNotificationsNonParties();
  } else if (retablissementProuve(resultat.serieEchecs, dernierSuccesDate, maintenant)) {
    // 🔑 PREUVE POSITIVE, et elle seule — voir `retablissementProuve`, qui porte
    // les deux corrections de la relecture du 2026-09-17.
    try {
      const fermees = await resoudreAlertesParCode(["emails_echecs_consecutifs"]);
      if (fermees > 0) {
        resultat.alertesResolues.push("emails_echecs_consecutifs");
        console.warn(
          `[email-sante] ✅ les envois sont repartis : ${fermees} alerte(s) « série d'échecs » refermée(s).`,
        );
      }
    } catch (e) {
      console.error(
        "[email-sante] fermeture automatique impossible :",
        e instanceof Error ? e.message : String(e),
      );
    }
  }

  if (resultat.echecsRecents >= SEUIL_ECHECS) {
    const titre = `${resultat.echecsRecents} e-mails en échec sur ${FENETRE_ECHECS_H} h`;
    const message =
      `Le relais SMTP refuse ou n'aboutit pas. Vérifier en priorité les identifiants Zoho ` +
      `(SMTP_USER / SMTP_PASS côté Coolify) puis le quota horaire du compte. ` +
      `Détail par envoi : console → Ops & monitoring → E-mails envoyés, filtre « échec ».`;
    await leverAlerte("emails_en_echec", titre, message, resultat.echecsRecents);
    resultat.alertesLevees.push("emails_en_echec");
  }

  // 🔑 L'INSTRUMENT AVANT LA MESURE (2026-08-31). Cette alerte-ci ne dit pas
  // qu'un rebond a eu lieu : elle dit qu'aucun rebond ne PEUT être vu. Sans
  // elle, `rebondsRecents: 0` se lisait comme « aucun destinataire injoignable »
  // alors qu'il fallait lire « je n'ai aucun moyen de le savoir ». C'est le même
  // défaut que `mesureIndisponible` ci-dessus, sur un instrument qui n'a jamais
  // été branché plutôt que sur un instrument tombé en panne.
  if (resultat.detectionRebondsDebranchee) {
    await leverAlerte(
      "emails_rebonds_non_detectes",
      "Aucun rebond d'e-mail ne peut être détecté",
      `ZEPTOMAIL_WEBHOOK_KEY est absente : la route /api/zeptomail/webhook répond ` +
        `« non configuré » sans rien lire, donc le statut « rebond » ne peut JAMAIS être ` +
        `écrit. Un compteur de rebonds à zéro ne prouve donc rien — une convocation ou une ` +
        `confirmation de rendez-vous peut être refusée par le serveur destinataire sans que ` +
        `personne ne l'apprenne. Créer le webhook côté ZeptoMail, puis poser sa clé dans ` +
        `Coolify (application WEB, scope RUN) et redémarrer.`,
      0,
    );
    resultat.alertesLevees.push("emails_rebonds_non_detectes");
  } else if (resultat.rebondsRecents >= SEUIL_REBONDS) {
    const titre = `${resultat.rebondsRecents} e-mail(s) rejeté(s) par le destinataire sur ${FENETRE_REBONDS_H} h`;
    const message =
      `Ces messages ont été acceptés par le relais puis REFUSÉS à l'arrivée : ils ne sont ` +
      `jamais parvenus. Adresse erronée, boîte pleine ou domaine qui nous rejette. ` +
      `Détail : console → Ops & monitoring → E-mails envoyés, filtre « rebond ». ` +
      `Un rebond dur répété sur un même domaine abîme la réputation d'envoi : le traiter.`;
    await leverAlerte("emails_rebonds", titre, message, resultat.rebondsRecents);
    resultat.alertesLevees.push("emails_rebonds");
  } else if (
    resultat.rebondsRecents === 0 &&
    silenceDepuis !== null &&
    maintenant.getTime() - silenceDepuis.getTime() >= FENETRE_REBONDS_H * 3600_000
  ) {
    // La fenêtre du résumé est vide. Il se ferme ; un rebond dur sans alerte reçoit d'abord la sienne.
    try {
      if (
        (await rebondsResumesTousSuivis()) &&
        (await refermerAlertesRetablies("emails_rebonds", maintenant))
      ) {
        resultat.alertesResolues.push("emails_rebonds");
      }
    } catch (e) {
      console.error(
        "[email-sante] fermeture du résumé des rebonds impossible :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }

  // Les alertes « rebond définitif » se ferment sur preuve. Détection débranchée : aucune, un
  // envoi « non rejeté » ne prouverait rien.
  if (!resultat.detectionRebondsDebranchee) {
    try {
      if ((await fermerRebondsDursRegles(maintenant, silenceDepuis)) > 0) {
        resultat.alertesResolues.push("email_rebond_dur");
      }
    } catch (e) {
      console.error(
        "[email-sante] fermeture des rebonds définitifs impossible :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }

  // ── Lot 3 (2026-09-02) — le statut « approuvé » n'a aucun écran ─────────
  // La transition a_valider → approuve est commitée AVANT la mise en file. Si
  // le conteneur meurt entre les deux (redéploiement Coolify), la ligne reste
  // « approuvé » : absente de « En attente », absente de « Traités »,
  // ni ré-approuvable ni refusable. Un tombeau, et l'email n'est jamais parti.
  // Le contrôle horaire la remet en attente et le dit.
  try {
    const avantApprouve = new Date(maintenant.getTime() - AGE_APPROUVE_ABANDONNE_MIN * 60_000);
    // OUT-1 — UNE règle (`trancherApprouveAncien`) : état RÉEL de la tâche `outbox-<id>` dans la
    // file, puis dernière ligne du journal. On ne remet « à valider » que ce dont on SAIT que rien
    // n'est parti ; ce qui est parti est constaté (lien masqué) ; le reste est signalé.
    const anciens = await prisma.emailOutbox.findMany({
      where: { statut: "approuve", approuveAt: { lt: avantApprouve } },
      // Balayage borné : les plus anciennes d'abord ; le reste est repris au passage suivant.
      orderBy: { approuveAt: "asc" },
      take: 200,
      select: {
        id: true,
        template: true,
        payload: true,
        approuveAt: true,
        entityType: true,
        entityId: true,
      },
    });
    // Lecture du journal AVANT toute écriture : une panne ici lève, donc rien n'est écrit.
    const dernierParTache = new Map<string, { id: string; status: string; error: string | null }>();
    if (anciens.length > 0) {
      const journaux = await prisma.emailLog.findMany({
        where: { jobId: { in: anciens.map((a) => cleTacheOutbox(a.id)) } },
        orderBy: { createdAt: "desc" },
        select: { id: true, jobId: true, status: true, error: true },
      });
      for (const j of journaux) {
        if (j.jobId !== null && !dernierParTache.has(j.jobId)) {
          dernierParTache.set(j.jobId, { id: j.id, status: j.status, error: j.error });
        }
      }
    }
    const aRemettre: Array<{ id: string; approuveAt: Date }> = [];
    const numerosDevisBrouillon: string[] = [];
    let incertains = 0;
    let constates = 0;
    let fileJoignable = true;
    for (const a of anciens) {
      if (a.approuveAt === null) continue;
      const cle = cleTacheOutbox(a.id);
      const journal = dernierParTache.get(cle) ?? null;
      // File non « ready » (à la première lecture ou plus tard) : AUCUNE écriture sur cette ligne.
      let tache: EtatTacheOutbox = "absente";
      if (fileJoignable) {
        try {
          // Import tardif : `queues.ts` (BullMQ) n'est chargé que si une ligne est à trancher.
          const { lireEtatTacheOutbox } = await import("@/server/queue/queues");
          tache = await lireEtatTacheOutbox(cle);
        } catch (e) {
          if (!(e instanceof FileInjoignable)) throw e;
          fileJoignable = false;
        }
      }
      if (!fileJoignable) {
        incertains++;
        continue;
      }
      const decision = trancherApprouveAncien({
        tache,
        journal,
        approuveAt: a.approuveAt,
        maintenant,
      });
      if (decision === "parti") {
        const masque = masquerLienSignaturePayload(a.template, a.payload);
        const m = await prisma.emailOutbox.updateMany({
          where: { id: a.id, statut: "approuve" },
          data: {
            statut: "envoye",
            envoyeAt: maintenant,
            ...(masque.modifie ? { payload: masque.payload as Prisma.InputJsonValue } : {}),
          },
        });
        if (m.count === 1) {
          constates++;
          if (
            tache === "presente" &&
            journal !== null &&
            journal.error === MOTIF_CONSTAT_TACHE_ABSENTE
          ) {
            await prisma.emailLog.updateMany({
              where: { id: journal.id, error: MOTIF_CONSTAT_TACHE_ABSENTE },
              data: { error: null },
            });
          }
          if (a.template === "devis-envoi" && a.entityType === "Devis" && a.entityId) {
            const devis = await prisma.devis.findUnique({
              where: { id: a.entityId },
              select: { numero: true, statut: true },
            });
            if (devis?.statut === "brouillon") numerosDevisBrouillon.push(devis.numero);
          }
        }
      } else if (decision === "rien_parti") {
        aRemettre.push({ id: a.id, approuveAt: a.approuveAt });
      } else if (decision === "orphelin") {
        // Remis « à valider » seulement si le journal a VRAIMENT été clos (1 ligne). Sinon (0 : ligne
        // déjà close ailleurs, ou plus `pending`) on ne sait pas : la ligne reste « approuvé ».
        if ((await marquerAnnule(cle, MOTIF_ORPHELIN_CLOS)) === 1) {
          aRemettre.push({ id: a.id, approuveAt: a.approuveAt });
        } else {
          incertains++;
        }
      } else {
        if (decision === "constat_1" && journal !== null) {
          await prisma.emailLog.updateMany({
            where: { id: journal.id, status: EmailLogStatus.pending },
            data: { error: MOTIF_CONSTAT_TACHE_ABSENTE },
          });
        }
        incertains++;
      }
    }
    let remis = 0;
    for (const r of aRemettre) {
      const u = await prisma.emailOutbox.updateMany({
        where: { id: r.id, statut: "approuve", approuveAt: r.approuveAt },
        data: { statut: "a_valider", approuveAt: null, approuveById: null },
      });
      remis += u.count;
    }
    resultat.approuvesEnvoiIncertain = incertains + constates;
    if (resultat.approuvesEnvoiIncertain > 0) {
      const devisBrouillon =
        numerosDevisBrouillon.length > 0
          ? ` Devis restés brouillon alors que l'e-mail est parti : ${numerosDevisBrouillon.join(", ")}. ` +
            `Un seul e-mail est parti : si le lien de signature qu'il porte ne marche plus, le client ` +
            `ne peut pas signer. Renvoyer le devis depuis sa fiche envoie un second e-mail et coupe ` +
            `le lien du premier. Le devis redevient modifiable dès que sa ligne passe « envoyé ».`
          : "";
      await leverAlerte(
        "emails_envoi_incertain",
        `${resultat.approuvesEnvoiIncertain} e-mail(s) d'issue inconnue : vérifier avant toute nouvelle approbation`,
        `${resultat.approuvesEnvoiIncertain} e-mail(s) d'issue inconnue ou partis sans trace dans la corbeille.` +
          `${devisBrouillon} Ne pas les approuver de nouveau ; vérifier d'abord dans E-mails envoyés.`,
        resultat.approuvesEnvoiIncertain,
      );
      resultat.alertesLevees.push("emails_envoi_incertain");
    }
    resultat.approuvesRemisEnAttente = remis;
    if (remis > 0) {
      await leverAlerte(
        "emails_approuves_abandonnes",
        `${remis} e-mail(s) approuvé(s) jamais partis, remis en attente`,
        `Ils avaient été approuvés il y a plus de ${AGE_APPROUVE_ABANDONNE_MIN} minutes sans être ` +
          `mis en file (conteneur redéployé entre l'approbation et l'envoi, ou Redis coupé). Ils sont ` +
          `de retour dans la corbeille « E-mails à valider » : les relire et les approuver de nouveau.`,
        remis,
      );
      resultat.alertesLevees.push("emails_approuves_abandonnes");
    }
  } catch (e) {
    // Le nom de la classe seulement : un message d'erreur peut porter une adresse ou un lien.
    console.error(
      "[email-sante] balayage des « approuvé » abandonnés impossible :",
      e instanceof Error ? e.name : "inconnue",
    );
  }

  if (resultat.issuesInconnues > 0) {
    // La date du dernier cas DISTINGUE les incidents : une alerte résolue n'est pas recréée à
    // message identique, et un nouvel incident en change le message.
    let dernierCas = "date inconnue";
    try {
      const { _max } = await prisma.emailLog.aggregate({
        where: whereIssueInconnue(depuisInconnues),
        _max: { dueAt: true, createdAt: true },
      });
      const dates = [_max.dueAt, _max.createdAt].filter((d): d is Date => d !== null);
      if (dates.length > 0) {
        dernierCas = new Date(Math.max(...dates.map((d) => d.getTime()))).toLocaleString("fr-FR", {
          timeZone: "Europe/Paris",
          dateStyle: "short",
          timeStyle: "medium",
        });
      }
    } catch (e) {
      console.error(
        "[email-sante] date du dernier cas illisible :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
    await leverAlerte(
      "emails_abandonnes_issue_inconnue",
      `${resultat.issuesInconnues} e-mail(s) d'issue inconnue, à vérifier`,
      `Dernier cas : ${dernierCas}. Délai dépassé ou connexion coupée en cours d'envoi : ` +
        `l'e-mail a pu partir, ou non. ` +
        `Aucun nouvel essai automatique. Vérifier dans ZeptoMail avant tout renvoi à la main ` +
        `(console → E-mails envoyés, lignes « en attente » avec ce motif).`,
      resultat.issuesInconnues,
      undefined,
      { incident: dernierCas },
    );
    resultat.alertesLevees.push("emails_abandonnes_issue_inconnue");
  } else {
    // Se ferme quand plus AUCUNE ligne n'est d'issue inconnue, quel que soit son âge : chacune a
    // été confirmée partie ou non partie. La fenêtre de relance ne ferme rien à elle seule.
    try {
      if (
        (await prisma.emailLog.count({ where: whereIssueInconnue(new Date(0)) })) === 0 &&
        (await refermerAlertesRetablies("emails_abandonnes_issue_inconnue", maintenant))
      ) {
        resultat.alertesResolues.push("emails_abandonnes_issue_inconnue");
      }
    } catch (e) {
      console.error(
        "[email-sante] fermeture de l'issue inconnue impossible :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }

  if (resultat.bloquesEnFile > 0) {
    const titre = `${resultat.bloquesEnFile} e-mails enfilés mais jamais envoyés`;
    const message =
      `Des envois sont en attente depuis plus de ${AGE_BLOCAGE_MIN} minutes sans avoir été ` +
      `traités : la file n'est pas consommée. Vérifier que le conteneur worker tourne et que ` +
      `Redis répond. Tant que ce blocage dure, AUCUN e-mail ne part — convocations comprises.`;
    await leverAlerte("emails_bloques_en_file", titre, message, resultat.bloquesEnFile);
    resultat.alertesLevees.push("emails_bloques_en_file");
  }

  // AVANT les réponses : leur balayage des alertes non annoncées pousse aussi les nôtres.
  await veillerSurLesEmailsManuels(maintenant, resultat);
  await veillerSurLesReponses(maintenant, resultat);

  return resultat;
}

/**
 * Veille des réponses écrites à la main (W1-S2). Ne fait JAMAIS échouer le cron.
 *
 * ⚠️ Import dynamique : la veille importe `queues.ts`, qui importe le worker des crons, qui
 * importe CE module — un import statique ferait un cycle.
 */
async function veillerSurLesReponses(maintenant: Date, resultat: SanteEmails): Promise<void> {
  try {
    const { veillerReponsesEnCours } = await import("./veille-reponses-en-cours");
    // Trace écrite AVANT la clôture : un arrêt du worker ne laisse aucune ligne close sans alerte.
    const tracees = new Set<string>();
    const tracer = async (lot: ReponseSignalee[]) => {
      const faites = await tracerInterrompues(lot, maintenant);
      for (const r of faites) tracees.add(cleReponse(r));
      return faites;
    };
    const veille = await veillerReponsesEnCours(maintenant, { tracer });
    resultat.reponsesEnFileDepuisTrop = veille.enFileDepuisTrop.length;
    resultat.reponsesPerduesCloses = veille.perduesCloses.length;
    resultat.reponsesMesureImpossible = veille.mesureImpossible;
    resultat.redisConfig = veille.redis;

    if (veille.mesureImpossible) {
      const constat =
        "[email-sante] veille des réponses : file d'envoi illisible ou tronquée, rien n'a été changé";
      console.warn(constat);
      capturerMessage(constat);
    }

    // Une alerte PAR RÉPONSE. Les annonces Telegram sont retenues ici, puis envoyées ensemble.
    const annonces: Annonce[] = [];
    for (const r of veille.enFileDepuisTrop) {
      await leverAlerte(
        "reponses_envoi_bloque",
        "Réponse écrite à la main en cours d'envoi depuis plus d'une heure",
        `${designerReponse(r)} Envoi en file depuis le ${dateParis(r.enFileDepuis ?? r.repliedAt)} ` +
          "(attente ou reports répétés : base ou Redis en difficulté). Rien n'est renvoyé en plus. " +
          "Si cela dure, vérifier le conteneur worker et Redis.",
        1,
        undefined,
        { incident: `${r.replyId}:${(r.enFileDepuis ?? r.repliedAt).getTime()}` },
        // Alerte inchangée : on annonce quand même, la clé de 24 h limite à un message par jour.
        { type: "ReponseEcrite", id: `${r.gabarit}:${r.replyId}`, annonces },
      );
    }
    if (veille.enFileDepuisTrop.length > 0) {
      resultat.alertesLevees.push("reponses_envoi_bloque");
    } else if (!veille.mesureImpossible) {
      const fermees = await resoudreAlertesParCode(["reponses_envoi_bloque"]);
      if (fermees > 0) resultat.alertesResolues.push("reponses_envoi_bloque");
      // Message daté : la même réponse de nouveau bloquée doit pouvoir rouvrir l'alerte.
      await refermerAlertesRetablies("reponses_envoi_bloque", maintenant);
    }
    // D'autres réponses sont encore bloquées : on referme celles qui ne le sont plus. Liste au
    // plafond du lot : elle est peut-être incomplète, on ne referme rien.
    const bloquees = veille.enFileDepuisTrop;
    if (!veille.mesureImpossible && bloquees.length > 0 && bloquees.length < LOT_PAR_PASSAGE) {
      const encoreEnRetard = new Set(bloquees.map((r) => normaliserCibleId(cleReponse(r))));
      if (await refermerAlertesRetablies("reponses_envoi_bloque", maintenant, encoreEnRetard)) {
        resultat.alertesResolues.push("reponses_envoi_bloque");
      }
    }

    const interrompues = [...veille.perduesCloses, ...veille.interrompuesSansAlerte];
    await tracerInterrompues(
      interrompues.filter((r) => !tracees.has(cleReponse(r))),
      maintenant,
    );
    if (interrompues.length > 0) {
      resultat.alertesLevees.push("reponses_envoi_interrompu");
    }
    // La ligne a bougé entre la trace et l'écriture : son alerte n'a plus d'objet.
    for (const r of veille.tracesSansCloture ?? []) {
      // Sauf si elle a bougé VERS une issue inconnue (écrite par le worker) : l'alerte reste.
      if (await resteIssueInconnue(r)) continue;
      const alerte = {
        code: "reponses_envoi_interrompu",
        cibleId: normaliserCibleId(cleReponse(r)),
      };
      const fermeture = await prisma.alerteSysteme.updateMany({
        where: { ...alerte, resolue: false },
        data: { resolue: true, resolueAt: maintenant },
      });
      // Relue APRÈS la fermeture : une issue inconnue écrite entre-temps trouverait une alerte
      // fermée, et le rattrapage se tairait. On rouvre seulement ce qu'on vient de fermer.
      if (fermeture.count > 0 && (await resteIssueInconnue(r))) {
        await prisma.alerteSysteme.updateMany({
          where: { ...alerte, resolue: true, resolueAt: maintenant },
          data: { resolue: false, resolueAt: null },
        });
      }
    }
    // Toutes les alertes ouvertes jamais annoncées, et pas seulement celles de ce passage.
    annonces.push(...(await interrompuesNonAnnoncees()));
    await annoncerReponses(annonces);

    if (veille.redis && veille.redis.politique === "noeviction" && veille.redis.aof) {
      if (await refermerAlertesRetablies("redis_config_risque", maintenant)) {
        resultat.alertesResolues.push("redis_config_risque");
      }
    }

    if (veille.redis && (veille.redis.politique !== "noeviction" || !veille.redis.aof)) {
      await leverAlerte(
        "redis_config_risque",
        "Redis peut perdre des clés : la protection anti-doublon des réponses est fragilisée",
        `Redis peut perdre des clés (politique ${veille.redis.politique}, AOF ${veille.redis.aof ? "oui" : "non"}) : ` +
          "le verrou et la trace d'envoi des réponses écrites à la main pourraient disparaître, et un " +
          "doublon devenir possible. Régler maxmemory-policy noeviction et appendonly yes, puis redémarrer Redis.",
        1,
        undefined,
        { incident: `${veille.redis.politique}:${veille.redis.aof}` },
      );
      resultat.alertesLevees.push("redis_config_risque");
    }
  } catch (e) {
    resultat.reponsesMesureImpossible = true;
    console.error(
      "[email-sante] veille des réponses impossible, rien n'a été changé :",
      e instanceof Error ? e.name : "inconnue",
    );
    capturerException(e);
  }
}

const cleReponse = (r: ReponseSignalee): string => `${r.gabarit}:${r.replyId}`;

const cibleEmailManuel = (r: EmailManuelSignale): string => `${r.emailManuelId}:${r.n}`;

/**
 * Veille des e-mails écrits à la main restés `en_file` (lot 6). Ne fait JAMAIS échouer le cron.
 * Une alerte par e-mail et par mise en file, écrite AVANT la clôture, sans donnée de personne.
 * Telegram la reçoit par le balayage des alertes non annoncées, avec celles des réponses.
 */
async function veillerSurLesEmailsManuels(maintenant: Date, resultat: SanteEmails): Promise<void> {
  try {
    const { veillerEmailsManuels } = await import("./veille-reponses-en-cours");
    const veille = await veillerEmailsManuels(maintenant, { tracer: tracerEmailsManuels });
    if (veille.mesureImpossible) {
      const constat =
        "[email-sante] veille des e-mails manuels : file ou Redis illisible, rien n'a été changé";
      console.warn(constat);
      capturerMessage(constat);
    }
    if (veille.closes.length + (veille.signalees?.length ?? 0) > 0) {
      resultat.alertesLevees.push("emails_manuels_interrompus");
    }
    // La ligne a bougé entre la trace et l'écriture : son alerte n'a plus d'objet.
    for (const r of veille.tracesSansCloture) await refermerAlerteSansObjet(r, maintenant);
  } catch (e) {
    console.error(
      "[email-sante] veille des e-mails manuels impossible :",
      e instanceof Error ? e.name : "inconnue",
    );
    capturerException(e);
  }
}

async function tracerEmailsManuels(lot: EmailManuelSignale[]): Promise<EmailManuelSignale[]> {
  const faites: EmailManuelSignale[] = [];
  for (const r of lot) {
    const inconnue = r.issue === "issue_inconnue";
    const titre = inconnue
      ? "E-mail écrit à la main interrompu : à vérifier dans ZeptoMail"
      : "E-mail écrit à la main jamais parti : à renvoyer";
    const message =
      `E-mail mis en envoi le ${dateParis(r.misEnFileLe)}, fiche ${r.entiteType} ${r.entiteId}, ` +
      `référence ${r.emailManuelId}. ` +
      (inconnue
        ? `On ne sait pas s'il est parti ; rien n'est renvoyé. ${
            r.motif === MOTIF_MANUEL_TROP_ANCIEN
              ? r.motif.slice(PREFIXE_ISSUE_INCONNUE.length)
              : CONSIGNE_VERIFIER_ZEPTOMAIL
          }`
        : "Rien n'est parti et rien n'est renvoyé tout seul : son auteur peut réessayer.");
    console.error(`[email-sante] ⛔ ${titre} — ${message}`);
    try {
      await creerOuActualiser({
        code: "emails_manuels_interrompus",
        niveau: "critique",
        titre,
        message,
        cibleType: "EmailManuel",
        cibleId: cibleEmailManuel(r),
        // `issue` entre dans la clé Telegram : « à vérifier » ne doit pas être avalé par
        // l'annonce « jamais parti » du même jour.
        metadata: { compte: 1, essai: r.n, issue: r.issue },
      });
      faites.push(r);
    } catch (e) {
      console.error(
        "[email-sante] alerte console impossible (emails_manuels_interrompus) :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }
  return faites;
}

type EtatEmailManuel = "issue_inconnue" | "jamais_parti" | "autre" | "illisible";

/**
 * Ce que la ligne dit AUJOURD'HUI, par son motif seul : une ligne passée `retenu` (effacement)
 * garde « issue inconnue », et un autre passage a pu écrire « jamais parti » avant celui-ci.
 * Une ligne remise en file depuis (autre numéro) ne dit plus rien de cette alerte.
 * Seul « autre » retire à l'alerte son objet.
 */
async function etatEmailManuel(r: EmailManuelSignale): Promise<EtatEmailManuel> {
  try {
    const ligne = await prisma.emailManuel.findUnique({
      where: { id: r.emailManuelId },
      select: { motif: true, tentatives: true },
    });
    if (ligne && ligne.tentatives !== r.n) return "autre";
    if (estIssueInconnue(ligne?.motif)) return "issue_inconnue";
    return ligne?.motif === MOTIF_MANUEL_JAMAIS_PARTI ? "jamais_parti" : "autre";
  } catch {
    return "illisible";
  }
}

/** L'alerte reste : son texte ne doit pas dire « jamais parti » d'un e-mail peut-être parti. */
async function garderAlerte(r: EmailManuelSignale, etat: EtatEmailManuel): Promise<void> {
  if (etat === "issue_inconnue" && r.issue === "rejouable") {
    await tracerEmailsManuels([{ ...r, issue: "issue_inconnue" }]);
  }
}

/**
 * La ligne a bougé entre la trace et l'écriture : son alerte n'a plus d'objet, sauf si elle a
 * bougé vers une issue inconnue (écrite par le worker) ou vers « jamais parti » (autre passage),
 * ou si on ne peut pas la relire.
 */
async function refermerAlerteSansObjet(r: EmailManuelSignale, maintenant: Date): Promise<void> {
  const avant = await etatEmailManuel(r);
  if (avant !== "autre") return garderAlerte(r, avant);
  const ouvertes = await prisma.alerteSysteme.findMany({
    where: {
      code: "emails_manuels_interrompus",
      cibleId: normaliserCibleId(cibleEmailManuel(r)),
      resolue: false,
    },
    select: { id: true, message: true },
  });
  for (const a of ouvertes) {
    // Message daté : sans cela, `creerOuDedup` tiendrait la même alerte pour « déjà traitée » au
    // passage suivant et la ligne serait close sans alerte ouverte.
    const fermeture = await prisma.alerteSysteme.updateMany({
      where: { id: a.id, resolue: false },
      data: {
        message: `${a.message} Écartée le ${dateParis(maintenant)}${MENTION_ALERTE_ECARTEE}`,
        resolue: true,
        resolueAt: maintenant,
      },
    });
    if (fermeture.count === 0) continue;
    // Relue APRÈS la fermeture : un motif à signaler écrit entre-temps resterait sans alerte.
    const apres = await etatEmailManuel(r);
    if (apres === "autre") continue;
    await prisma.alerteSysteme.updateMany({
      where: { id: a.id, resolue: true, resolueAt: maintenant },
      data: { message: a.message, resolue: false, resolueAt: null },
    });
    await garderAlerte(r, apres);
  }
}

/** Au-delà, une perte est « ancienne » : au rattrapage, les anciennes se regroupent. */
const AGE_REPONSE_ANCIENNE_MS = 24 * 3600_000;

const CONSIGNE_INTERROMPUE =
  "Chercher le destinataire dans ZeptoMail (page E-mails envoyés, bouton ZeptoMail, onglet " +
  "Processed emails). S'il y figure et n'y est pas en rebond, cliquer « Marquer comme envoyée » " +
  "sur la réponse : elle est notée envoyée, rien n'est renvoyé, et elle ne pourra plus être " +
  "renvoyée. S'il n'y figure pas, « Réessayer », après avoir confirmé la vérification.";

/**
 * Écrit l'alerte console des réponses interrompues, sans rien annoncer. Rend les réponses dont la
 * trace existe (une alerte inchangée compte). Jusqu'à 5 anciennes : une alerte par réponse ;
 * au-delà, UNE alerte récapitulative qui garde toutes les références.
 */
async function tracerInterrompues(
  lot: ReponseSignalee[],
  maintenant: Date,
): Promise<ReponseSignalee[]> {
  const ancienne = (r: ReponseSignalee) =>
    maintenant.getTime() - (r.tentativeLe ?? r.repliedAt).getTime() > AGE_REPONSE_ANCIENNE_MS;
  const anciennes = lot.filter(ancienne);
  const regroupees = anciennes.length > MAX_ANNONCES_REPONSES ? anciennes : [];
  const faites: ReponseSignalee[] = [];

  const ecrire = async (
    reponses: ReponseSignalee[],
    alerte: { titre: string; message: string; cibleType: string; cibleId: string },
    metadata: Record<string, unknown>,
  ) => {
    console.error(`[email-sante] ⛔ ${alerte.titre} — ${alerte.message}`);
    try {
      await creerOuActualiser({
        code: "reponses_envoi_interrompu",
        niveau: "critique",
        ...alerte,
        metadata: {
          compte: reponses.length,
          detecteLe: maintenant.toISOString(),
          ...metadata,
        },
      });
      faites.push(...reponses);
    } catch (e) {
      console.error(
        "[email-sante] alerte console impossible (reponses_envoi_interrompu) :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  };

  if (regroupees.length > 0) {
    const empreinte = createHash("sha256")
      .update(
        regroupees
          .map((r) => `${cleReponse(r)}:${r.essais}`)
          .sort()
          .join("|"),
      )
      .digest("hex")
      .slice(0, 32);
    const titre = `${regroupees.length} réponses écrites à la main interrompues : à vérifier dans ZeptoMail`;
    await ecrire(
      regroupees,
      {
        titre,
        message:
          "Envois interrompus, en « issue inconnue » : rien n'a été renvoyé. " +
          `${CONSIGNE_INTERROMPUE}\n` +
          regroupees.map((r) => `- ${designerReponse(r)} Réessais faits : ${r.essais}.`).join("\n"),
        cibleType: CIBLE_LOT_REPONSES,
        cibleId: `lot:${empreinte}`,
      },
      {
        references: regroupees.map((r) => ({
          gabarit: r.gabarit,
          replyId: r.replyId,
          ficheId: r.ficheId,
          essai: r.essais,
        })),
        annonce:
          "La liste des réponses est dans la console, page Qualiopi « À traiter ». " +
          "Rien n'a été renvoyé.",
      },
    );
  }

  for (const r of lot.filter((x) => !regroupees.includes(x))) {
    await ecrire(
      [r],
      {
        titre: "Réponse écrite à la main interrompue : à vérifier dans ZeptoMail",
        message:
          `${designerReponse(r)} Envoi interrompu (réessais faits : ${r.essais}) : elle est en ` +
          `« issue inconnue », rien n'a été renvoyé. ${CONSIGNE_INTERROMPUE}`,
        cibleType: "ReponseEcrite",
        cibleId: cleReponse(r),
      },
      { essai: r.essais },
    );
  }
  return faites;
}

/** Les alertes d'interruption OUVERTES que Telegram n'a pas encore reçues. */
async function interrompuesNonAnnoncees(): Promise<Annonce[]> {
  try {
    const ouvertes = await prisma.alerteSysteme.findMany({
      where: {
        code: { in: ["reponses_envoi_interrompu", "emails_manuels_interrompus"] },
        resolue: false,
      },
      orderBy: { createdAt: "desc" },
      take: 1000,
      select: { id: true, code: true, cibleId: true, titre: true, message: true, metadata: true },
    });
    const jour = new Date().toISOString().slice(0, 10);
    return ouvertes.flatMap((a) => {
      const meta = (a.metadata ?? {}) as Record<string, unknown>;
      if (meta["annoncee"] === true) return [];
      return [
        {
          code: a.code,
          titre: a.titre,
          message: typeof meta["annonce"] === "string" ? meta["annonce"] : a.message,
          compte: typeof meta["compte"] === "number" ? meta["compte"] : 1,
          cle:
            `email-sante:${a.code}:${jour}:${a.cibleId}:${String(meta["essai"] ?? 0)}` +
            (typeof meta["issue"] === "string" ? `:${meta["issue"]}` : ""),
          alerte: { id: a.id, metadata: meta },
        },
      ];
    });
  } catch (e) {
    console.error(
      "[email-sante] alertes à annoncer illisibles :",
      e instanceof Error ? e.name : "inconnue",
    );
    return [];
  }
}

/** Au-delà, la liste est peut-être incomplète : on ne ferme rien. */
const PLAFOND_REBONDS_RELUS = 500;

/**
 * Le résumé « rejetés sur 24 h » peut-il se fermer sans rien faire disparaître ? Un rebond
 * temporaire ne le retient pas. Un rebond dur porte son alerte par adresse (`email_rebond_dur`),
 * ouverte ou résolue depuis ce rebond ; à défaut, on la crée ici. Un blocage levé a été traité, une
 * adresse effacée n'a plus de suite. Peut lever (le résumé reste alors).
 */
async function rebondsResumesTousSuivis(): Promise<boolean> {
  const ouvertes = await prisma.alerteSysteme.findMany({
    where: { code: "emails_rebonds", resolue: false },
    select: { createdAt: true },
  });
  if (ouvertes.length === 0) return true;
  const debut = Math.min(...ouvertes.map((a) => a.createdAt.getTime()));
  const rebonds = await prisma.emailLog.findMany({
    where: {
      status: EmailLogStatus.bounced,
      bouncedAt: { gte: new Date(debut - FENETRE_REBONDS_H * 3600_000) },
      OR: [{ bounceType: null }, { bounceType: { notIn: ["soft", BOUNCE_TYPE_LEVE] } }],
    },
    select: { recipient: true, bounceType: true, bouncedAt: true },
    take: PLAFOND_REBONDS_RELUS,
  });
  if (rebonds.length >= PLAFOND_REBONDS_RELUS) return false;
  /** Cible → son rebond dur le plus récent. */
  const cibles = new Map<string, { adresse: string; rebonditLe: number }>();
  for (const r of rebonds) {
    if (r.bounceType === "soft" || r.bounceType === BOUNCE_TYPE_LEVE) continue;
    if (r.recipient.endsWith("@erased.local")) continue;
    const empreinte = hashEmailForLookup(r.recipient);
    if (empreinte === null) return false;
    const cible = cibleIdAlerteDepuisEmpreinte(empreinte);
    const rebonditLe = Math.max(cibles.get(cible)?.rebonditLe ?? 0, r.bouncedAt?.getTime() ?? 0);
    cibles.set(cible, { adresse: r.recipient, rebonditLe });
  }
  if (cibles.size === 0) return true;
  const suivies = await prisma.alerteSysteme.findMany({
    where: { code: "email_rebond_dur", cibleId: { in: [...cibles.keys()] } },
    select: { cibleId: true, resolue: true, resolueAt: true },
  });
  // Une alerte résolue AVANT le rebond ne le suit pas : elle a traité un rebond précédent.
  for (const [cible, { adresse, rebonditLe }] of cibles) {
    const suivi = suivies.some(
      (a) => a.cibleId === cible && (!a.resolue || (a.resolueAt?.getTime() ?? 0) >= rebonditLe),
    );
    if (!suivi) await alerterAdresseEnRebond(adresse, cible, new Date(rebonditLe));
  }
  return true;
}

/**
 * Donne à un rebond dur resté sans alerte sa propre alerte, regroupée par adresse : le résumé
 * « sur 24 h » peut alors se fermer sans que rien ne disparaisse. Peut lever.
 */
async function alerterAdresseEnRebond(
  adresse: string,
  cibleId: string,
  rebonditLe: Date,
): Promise<void> {
  await creerOuDedup({
    code: "email_rebond_dur",
    niveau: "important",
    titre: "Un e-mail a définitivement rebondi",
    message:
      `L'adresse « ${redactEmail(adresse)} » a refusé définitivement un envoi ` +
      `(dernier rebond le ${dateParis(rebonditLe)}). Tant que l'adresse n'est pas corrigée, ` +
      `cette personne ne recevra ni convocation, ni attestation.`,
    cibleType: "EmailLog",
    cibleId,
    // L'alerte est créée maintenant, le rejet est plus ancien : les preuves se datent de lui.
    metadata: { [CLE_DERNIER_REBOND]: rebonditLe.toISOString() },
  });
}

/**
 * Cause disparue : la sonde referme ses alertes de ce code, et date le message de TOUTES celles
 * déjà fermées. Sans cela, `creerOuDedup` tiendrait la prochaine dérive (même message) pour « déjà
 * traitée » et ne la rouvrirait jamais. Les cibles de `garder` ne sont pas rétablies : leurs
 * alertes restent telles quelles. Rend vrai si une alerte était ouverte.
 */
async function refermerAlertesRetablies(
  code: string,
  maintenant: Date,
  garder?: ReadonlySet<string>,
): Promise<boolean> {
  const alertes = await prisma.alerteSysteme.findMany({
    where: { code, NOT: { message: { contains: "Rétabli le" } } },
    select: { id: true, cibleId: true, message: true, resolue: true, resolueAt: true },
  });
  let ouverte = false;
  for (const a of alertes) {
    if (a.message.includes("Rétabli le")) continue;
    if (a.cibleId && garder?.has(a.cibleId)) continue;
    ouverte ||= !a.resolue;
    await prisma.alerteSysteme.update({
      where: { id: a.id },
      data: {
        message: `${a.message} Rétabli le ${dateParis(maintenant)}.`,
        resolue: true,
        resolueAt: a.resolueAt ?? maintenant,
      },
    });
  }
  return ouverte;
}

/** Vrai si la ligne est en « issue inconnue », ou illisible (dans le doute, on garde l'alerte). */
async function resteIssueInconnue(r: ReponseSignalee): Promise<boolean> {
  const args = { where: { id: r.replyId }, select: { deliveryStatus: true, errorMsg: true } };
  try {
    const ligne =
      r.gabarit === "submission-reply"
        ? await prisma.submissionReply.findUnique(args)
        : await prisma.jobApplicationReply.findUnique(args);
    return ligne?.deliveryStatus === "failed" && estIssueInconnue(ligne.errorMsg);
  } catch {
    return true;
  }
}

const dateParis = (d: Date): string =>
  d.toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "short", timeStyle: "short" });

/** Où trouver la réponse, sans aucune donnée personnelle. */
function designerReponse(r: ReponseSignalee): string {
  const fiche = r.gabarit === "submission-reply" ? "du message" : "de la candidature";
  return `Réponse du ${dateParis(r.repliedAt)}, sur la fiche ${fiche} ${r.ficheId}.`;
}

/**
 * Relâche les accusés de notification posés pendant que la chaîne était morte.
 *
 * Fail-soft : cette réparation ne doit jamais faire tomber le cron qui la porte.
 * Elle rend 0 plutôt que de lever.
 *
 * ⚠️ Elle ne s'appelle QUE sur une série d'échecs de chaîne avérée. L'appeler
 * inconditionnellement relâcherait des accusés parfaitement valides et
 * renverrait le même résumé tous les jours — le bruit qui désarme.
 */
async function relacherNotificationsNonParties(): Promise<number> {
  try {
    const { count } = await prisma.alerteSysteme.updateMany({
      where: { resolue: false, notifiedAt: { not: null } },
      data: { notifiedAt: null },
    });
    if (count > 0) {
      console.warn(
        `[email-sante] ${count} accusé(s) de notification relâché(s) : ils ont été posés ` +
          `pendant une panne d'envoi, donc aucun e-mail n'a pu arriver.`,
      );
    }
    return count;
  } catch (e) {
    console.error(
      "[email-sante] relâchement des accusés de notification impossible :",
      e instanceof Error ? e.message : String(e),
    );
    return 0;
  }
}

/**
 * Lève l'alerte sur les deux canaux hors bande, sans jamais laisser l'un
 * empêcher l'autre : Telegram peut être hors service sans que la console perde
 * sa trace, et réciproquement.
 */
async function leverAlerte(
  code: string,
  titre: string,
  message: string,
  compte: number,
  detail?: Record<string, unknown>,
  /** Fourni : Telegram se tait si l'alerte de CE message a déjà été résolue. */
  suivi?: { incident: string },
  /**
   * Fournie : une alerte par cible (W1-S2). L'annonce est retenue dans `annonces` au lieu de
   * partir.
   */
  cible?: { type: string; id: string; annonces: Annonce[] },
): Promise<void> {
  console.error(`[email-sante] ⛔ ${titre} — ${message}`);

  try {
    // 🔴 `creerOuActualiser` et non `creerOuDedup` : ces alertes décrivent un
    // ÉTAT QUI DURE, pas un fait accompli. Avec la dé-duplication muette, le
    // titre affiché restait figé sur le compte du premier passage pendant que la
    // panne grossissait — et comme aucun de ces codes ne se referme tout seul,
    // la toute première occurrence de l'histoire du système éteignait le signal
    // pour toutes les suivantes. Un fusible qui ne fond qu'une fois.
    const alerte = {
      code,
      niveau: "critique" as const,
      titre,
      message,
      metadata: { compte, detecteLe: new Date().toISOString(), ...(detail ?? {}) },
    };
    await creerOuActualiser(
      cible ? { ...alerte, cibleType: cible.type, cibleId: cible.id } : alerte,
    );
  } catch (e) {
    console.error(
      `[email-sante] alerte console impossible (${code}) :`,
      e instanceof Error ? e.message : String(e),
    );
  }

  if (suivi) {
    try {
      const resolue = await prisma.alerteSysteme.findFirst({
        where: { code, resolue: true, message },
        select: { id: true },
      });
      if (resolue) return;
    } catch {
      // Base illisible : on prévient quand même.
    }
  }

  const annonce: Annonce = {
    code,
    titre,
    message,
    compte,
    // Une panne d'envoi dure : sans clé de dédup, le passage horaire
    // reposterait la même alerte à chaque tour. Une par jour et par code
    // suffit à ne pas se faire oublier sans devenir du bruit.
    // Avec `suivi`, un nouvel incident du même jour n'est pas avalé par la clé du précédent.
    cle:
      `email-sante:${code}:${new Date().toISOString().slice(0, 10)}` +
      (suivi ? `:${suivi.incident}` : ""),
  };
  if (cible) cible.annonces.push(annonce);
  else await annoncer(annonce);
}

interface Annonce {
  code: string;
  titre: string;
  message: string;
  compte: number;
  cle: string;
  /** Alerte à noter « annoncée » quand Telegram a reçu le message. */
  alerte?: { id: string; metadata: Record<string, unknown> };
}

/** Au-delà de ce nombre de réponses dans un passage : un seul message regroupé. */
const MAX_ANNONCES_REPONSES = 5;

/**
 * Envoi ATTENDU (`sync`) : une alerte n'est notée « annoncée » (dans ses métadonnées) que si
 * Telegram répond `sent`. Sinon elle sera reprise au passage suivant. Telegram non configuré
 * (`skipped`) : reprise aussi, sans rien journaliser.
 */
async function annoncerReponses(annonces: Annonce[]): Promise<void> {
  if (annonces.length <= MAX_ANNONCES_REPONSES) {
    for (const a of annonces) {
      if (await annoncer(a, true)) await noterAnnoncees([a]);
    }
    return;
  }
  // La clé suit le CONTENU : mêmes réponses, un message par jour ; autres réponses, un nouveau.
  const empreinte = createHash("sha256")
    .update(
      annonces
        .map((a) => a.cle)
        .sort()
        .join("|"),
    )
    .digest("hex")
    .slice(0, 16);
  const total = annonces.reduce((n, a) => n + a.compte, 0);
  // Des e-mails manuels dans le lot : on ne les appelle pas des « réponses ».
  const avecManuels = annonces.some((a) => a.code === "emails_manuels_interrompus");
  const parti = await annoncer(
    {
      code: "reponses_envoi_a_verifier",
      titre: avecManuels
        ? `${total} envois écrits à la main à vérifier`
        : `${total} réponses écrites à la main à vérifier`,
      message: avecManuels
        ? "Envois interrompus, bloqués ou jamais partis. Le détail est dans la console, page " +
          "« À traiter »."
        : "Envois interrompus ou bloqués en file. Le détail est dans la console, page Qualiopi " +
          "« À traiter ».",
      compte: total,
      cle: `email-sante:reponses:${new Date().toISOString().slice(0, 10)}:${empreinte}`,
    },
    true,
  );
  if (parti) await noterAnnoncees(annonces);
}

async function noterAnnoncees(annonces: Annonce[]): Promise<void> {
  for (const { alerte } of annonces) {
    if (!alerte) continue;
    try {
      await prisma.alerteSysteme.update({
        where: { id: alerte.id },
        data: { metadata: { ...alerte.metadata, annoncee: true } as never },
      });
    } catch (e) {
      console.error(
        "[email-sante] alerte non notée annoncée :",
        e instanceof Error ? e.name : "inconnue",
      );
    }
  }
}

/** Rend vrai si Telegram a reçu le message (connu seulement en envoi attendu). */
async function annoncer(
  { code, titre, message, compte, cle }: Annonce,
  attendre = false,
): Promise<boolean> {
  try {
    const r = await notify({
      category: "MONITORING_ALERT",
      severity: "critical",
      // `legacyBody` est le seul champ que le formateur Telegram rend en clair ;
      // sans lui, le message arrive en JSON brut (cf. `legacyBodyOf` dans
      // `notifications/format.ts`). Une alerte illisible est une alerte ignorée.
      payload: { kind: code, details: { legacyBody: `${titre}\n\n${message}`, compte } },
      dedupKey: cle,
      dedupTtlSec: 24 * 3600,
      ...(attendre ? { sync: true } : {}),
    });
    return r.channels.telegram === "sent";
  } catch (e) {
    console.error(
      `[email-sante] notification hors bande impossible (${code}) :`,
      e instanceof Error ? e.message : String(e),
    );
    return false;
  }
}
