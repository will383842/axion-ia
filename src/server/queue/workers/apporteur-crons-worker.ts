/**
 * RÉSEAU D'APPORTEURS — passages planifiés (2026-09-27).
 *
 *   · `relance-invitation` (08:00 UTC) — rappels J+3 / J+7 de l'invitation à
 *     l'échange de 15 minutes, pour les personnes qui n'ont pas réservé
 *     (`features/commercial-application/relances-invitation-apporteur.ts`).
 *   · `reponses-entrantes` (toutes les 15 minutes, 2026-09-27) — relève dans
 *     la boîte Zoho Mail les réponses des candidats à leur invitation ; une
 *     réponse humaine arrête leurs rappels
 *     (`features/commercial-application/reponses-entrantes-apporteur.ts`).
 *   · `invitation-auto` (toutes les 5 minutes, 2026-09-28) — invite à
 *     l'échange de 15 minutes tout DOSSIER COMPLET d'apporteur (depuis le
 *     29/09 : plus le premier contact ni l'écran 1), et toute candidature à
 *     une offre commerciale, 15 minutes après sa réception
 *     (`features/commercial-application/invitation-auto.ts`).
 *     Le même passage ARCHIVE (2026-10-07) les apporteurs dont le contrat est
 *     contresigné ou l'issue « Non retenu » enregistrée, sur 7 jours glissants
 *     (`features/commercial-application/archivage-auto-apporteurs.ts`) ; les
 *     fiches plus anciennes relèvent du rattrapage manuel
 *     (`pnpm rattrapage:archivage-apporteurs`).
 *     Il RETIRE aussi (2026-12-08) les « Sans nouvelles » à 30 jours, et les
 *     RÉOUVRE dès que la personne se manifeste
 *     (`features/commercial-application/archivage-sans-nouvelles.ts`). Le rangement
 *     court au passage `reseau-quotidien` (07:00 UTC), avant le réseau ; le retour,
 *     au passage de 5 minutes.
 *   · `emails-zoho-envoyes` (toutes les 15 minutes, décalé, 2026-12) — relève le dossier « Envoyés »
 *     de Zoho : un e-mail écrit à la main à une personne connue apparaît dans l'historique de sa
 *     fiche (`features/admin-emails/zoho-envoyes/passage.ts`). ÉTEINT par défaut (`ZOHO_ENVOYES_SYNC`).
 *   · `contacts-reponses-entrantes` (toutes les 15 minutes, :11/:26/:41/:56, lot L5b, 2026-12) — relève dans la
 *     boîte Zoho les réponses des CONTACTS du site à nos e-mails, rangées dans le fil de leur demande
 *     (`features/admin-submissions/reponses-entrantes-contact.ts`). ÉTEINT par défaut
 *     (`CONTACTS_REPONSES_RECUES_ENABLED`).
 *   · `emails-non-ranges` (toutes les 15 minutes, :13/:28/:43/:58, 2026-12) — inscrit dans la console les
 *     messages reçus qui ne sont rattachés à aucun dossier (`features/emails-non-ranges/releve.ts`).
 *     N'envoie rien. ÉTEINT par défaut (`EMAILS_NON_RANGES_ENABLED`).
 *   · `reseau-quotidien` (07:00 UTC, 2026-10-05) — démarrage manuel du réseau :
 *     confirmations réputées acquises, fins de protection, commissions,
 *     vigilance, « commande signée » (`features/apporteurs-reseau/passage-quotidien.ts`).
 *     Manqué pendant un arrêt du worker : rejoué une fois au démarrage.
 *   · `reseau-facturation` (toutes les heures, minute 10 UTC, 2026-10-06) — seulement
 *     « commissions » et « autofacturation » : l'apporteur est facturé dès que sa commission est due.
 *     Même passage horaire (#39, PR 4) : demande de Kbis automatique + relance J+7, interrupteur
 *     `APPORTEURS_KBIS_AUTO` éteint par défaut (`features/apporteurs-reseau/kbis-auto.ts`).
 *
 * Doctrine de log : on ne journalise que ce qui s'est passé. Un passage qui ne
 * trouve rien à faire se tait ; un passage suspendu (lien de réservation absent)
 * le dit, parce que c'est une panne de configuration, pas une journée calme.
 */

import { Worker, type Job } from "bullmq";

import { erreurNeutre, nomErreurNeutre } from "@/features/apporteurs-reseau/nom-erreur-neutre";
import type { VerdictRattrapage } from "@/features/apporteurs-reseau/rattrapage-passage-quotidien";
import { captureWorkerError } from "@/server/queue/lib/sentry-worker";
import type { ApporteurCronJobData, ApporteurCronJobType } from "@/server/queue/types";

export const APPORTEUR_CRONS_QUEUE_NAME = "apporteur-crons";

export type { ApporteurCronJobData, ApporteurCronJobType };

// Lié au type : ajouter un `ApporteurCronJobType` sans l'ajouter ici casse `pnpm typecheck`
// (le Record est exhaustif), au lieu de laisser le NOUVEAU worker ignorer son propre job.
const NOMS_PAR_TYPE: Record<ApporteurCronJobType, true> = {
  "relance-invitation": true,
  "reponses-entrantes": true,
  "invitation-auto": true,
  "reseau-quotidien": true,
  "reseau-facturation": true,
  "releve-mensuel": true,
  "emails-zoho-envoyes": true,
  "contacts-reponses-entrantes": true,
  "emails-non-ranges": true,
  "demandes-reprise": true,
  "demandes-pages": true,
  "contact-auto": true,
  "sonde-livraison": true,
};
export const NOMS_CONNUS = Object.keys(NOMS_PAR_TYPE) as readonly ApporteurCronJobType[];

async function processJob(job: Job<ApporteurCronJobData>): Promise<void> {
  // 🔑 Aiguillage par le NOM du job (celui que `bootRepeatableJobs` pose),
  // repli sur `data.type`. Un job sans nom connu est journalisé et ignoré (voir plus bas) :
  // il ne retombe plus sur les rappels d'invitation.
  const est = (nom: string): boolean => job.name === nom || job.data?.type === nom;
  // Un nom inconnu est journalisé et IGNORÉ : il retombait sur les rappels d'invitation,
  // arrêtés le 26/10 (lot 0 du relevé mensuel : un ancien worker ne doit rien lancer
  // d'un nom qu'il ne connaît pas).
  if (!NOMS_CONNUS.some(est)) {
    console.warn(`[apporteur-crons] job au nom inconnu ignoré : « ${String(job.name)} »`);
    return;
  }
  // 🔑 AVANT le calcul de `type` : sinon un nom connu mais non traité retombe sur
  // `relance-invitation` (repli du ternaire ci-dessous).
  if (est("contact-auto")) {
    await passerContactAutoDuJob(job);
    return;
  }
  if (est("emails-zoho-envoyes")) {
    await passerEnvoyes();
    return;
  }
  if (est("contacts-reponses-entrantes")) {
    await passerContacts();
    return;
  }
  if (est("emails-non-ranges")) {
    await passerNonRanges();
    return;
  }
  if (est("sonde-livraison")) {
    await passerSonde();
    return;
  }
  if (est("demandes-reprise")) {
    await passerReprise(job);
    return;
  }
  if (est("demandes-pages")) {
    await passerDemandesPages();
    return;
  }
  const type = est("invitation-auto")
    ? "invitation-auto"
    : est("reponses-entrantes")
      ? "reponses-entrantes"
      : "relance-invitation";
  if (job.name === "reseau-facturation" || job.data?.type === "reseau-facturation") {
    await passerFacturation();
    return;
  }
  if (est("releve-mensuel")) {
    await passerReleves();
    return;
  }
  if (job.name === "reseau-quotidien" || job.data?.type === "reseau-quotidien") {
    // Le rangement des « Sans nouvelles » court ici : `relance-invitation` n'est plus
    // au programme depuis le 26/10. Sa panne n'empêche pas le reste du passage.
    await passerArchivageSansNouvelles(job);
    await passerReseau();
    return;
  }
  if (type === "invitation-auto") {
    await passerInvitations();
    await passerArchivage(job);
    await passerRetourSansNouvelles(job);
    await passerSurveillance(job);
    await passerControlePublication(job);
    return;
  }
  if (type === "reponses-entrantes") {
    await passerReponses();
    return;
  }
  // Import PARESSEUX : le passage tire `queues.ts`, importé par toute Server
  // Action — chargé à l'exécution, ce coût n'existe que dans le worker.
  const { passerRelancesInvitation } =
    await import("@/features/commercial-application/relances-invitation-apporteur");
  const r = await passerRelancesInvitation();
  if (r.suspendu) return; // déjà dit par le passage lui-même
  const parties = r.envoyees.j3 + r.envoyees.j7;
  if (parties > 0) {
    console.warn(
      `[apporteur-crons] rappels d'invitation : ${r.envoyees.j3} premier(s) rappel(s), ` +
        `${r.envoyees.j7} dernier(s) rappel(s), sur ${r.personnes} personne(s) invitée(s) ` +
        `dans la fenêtre — écartées : ${JSON.stringify(r.ecartees)}`,
    );
  }
}

async function passerInvitations(): Promise<void> {
  const { passerInvitationsAuto } =
    await import("@/features/commercial-application/invitation-auto");
  const r = await passerInvitationsAuto();
  if (r.suspendu) return; // déjà dit par le passage lui-même
  if (r.fichesCreees + r.envoyees + r.aReessayer > 0) {
    console.warn(
      `[apporteur-crons] invitation automatique : ${r.envoyees} invitation(s) envoyée(s), ` +
        `${r.fichesCreees} fiche(s) créée(s) depuis une candidature commerciale` +
        (r.aReessayer > 0 ? `, ${r.aReessayer} à reprendre au passage suivant` : "") +
        ` — écartées : ${JSON.stringify(r.ecartees)}`,
    );
  }
}

/** Fenêtre du passage automatique : le rattrapage manuel couvre l'avant. */
const FENETRE_ARCHIVAGE_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Range les apporteurs arrivés au bout (contresigné, non retenu). Une panne ici
 * ne fait PAS échouer le passage des invitations : elle se rapporte, et le
 * passage suivant (5 minutes) réessaie — l'écriture est idempotente.
 */
async function passerArchivage(job: Job<ApporteurCronJobData>): Promise<void> {
  try {
    const { archiverApporteursTermines } =
      await import("@/features/commercial-application/archivage-auto-apporteurs");
    const r = await archiverApporteursTermines({
      appliquer: true,
      depuis: new Date(Date.now() - FENETRE_ARCHIVAGE_MS),
    });
    if (r.archivees > 0) {
      console.warn(
        `[apporteur-crons] archivage automatique : ${r.archivees} fiche(s) archivée(s) ` +
          `(contrats contresignés : ${r.personnesContresignees}, non retenus : ${r.personnesNonRetenues})`,
      );
    }
    if (r.desarchivees > 0) {
      console.warn(
        `[apporteur-crons] archivage automatique : ${r.desarchivees} fiche(s) rouverte(s) ` +
          `(« Non retenu » corrigé en « Retenu »)`,
      );
    }
  } catch (err) {
    console.error("[apporteur-crons] archivage automatique en échec :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  }
}

/** Range les « Sans nouvelles » de 30 jours. Une panne se rapporte ; les rappels suivent quand même. */
async function passerArchivageSansNouvelles(job: Job<ApporteurCronJobData>): Promise<void> {
  try {
    const { archiverSansNouvelles } =
      await import("@/features/commercial-application/archivage-sans-nouvelles");
    const r = await archiverSansNouvelles({ appliquer: true });
    if (r.archivees > 0) {
      console.warn(
        `[apporteur-crons] sans nouvelles : ${r.archivees} fiche(s) archivée(s) ` +
          `pour ${r.personnesArchivees} personne(s) — écartées à la revérification : ${r.abandonnees}`,
      );
    }
  } catch (err) {
    console.error(
      "[apporteur-crons] archivage des sans nouvelles en échec :",
      nomErreurNeutre(err),
    );
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  }
}

/** Rouvre les « Sans nouvelles » dont la personne s'est manifestée. Une panne se rapporte seulement. */
async function passerRetourSansNouvelles(job: Job<ApporteurCronJobData>): Promise<void> {
  try {
    const { rouvrirSansNouvelles } =
      await import("@/features/commercial-application/archivage-sans-nouvelles");
    const r = await rouvrirSansNouvelles({ appliquer: true });
    if (r.rouvertes > 0) {
      console.warn(
        `[apporteur-crons] sans nouvelles : ${r.rouvertes} fiche(s) rouverte(s) ` +
          `pour ${r.personnes} personne(s) (signe de vie)`,
      );
    }
  } catch (err) {
    console.error("[apporteur-crons] retour des sans nouvelles en échec :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  }
}

async function noterReussite(
  nom: "reseau-quotidien" | "reseau-facturation" | "demandes-reprise",
): Promise<void> {
  try {
    const { noterPassageReussi } =
      await import("@/features/apporteurs-reseau/surveillance-passages");
    await noterPassageReussi(nom);
  } catch (err) {
    console.error("[apporteur-crons] horodatage du passage en échec :", nomErreurNeutre(err));
  }
}

/**
 * Contrôle de fraîcheur des passages d'argent (#2464 pt 5), au rythme de `invitation-auto`
 * (5 min). Se tait si tout est à jour ; sinon alerte INTERNE, une fois par jour. Ne fait jamais
 * échouer le passage des invitations.
 */
async function passerSurveillance(job: Job<ApporteurCronJobData>): Promise<void> {
  try {
    const { verifierPassages, verifierPassageDemandes } =
      await import("@/features/apporteurs-reseau/surveillance-passages");
    try {
      const signales = await verifierPassages();
      if (signales.length > 0) {
        console.warn(`[apporteur-crons] passage(s) en retard signalé(s) : ${signales.join(", ")}`);
      }
    } catch (err) {
      console.error("[apporteur-crons] surveillance des passages en échec :", nomErreurNeutre(err));
      captureWorkerError(
        "apporteur-crons",
        APPORTEUR_CRONS_QUEUE_NAME,
        job,
        erreurNeutre(err, "apporteur-crons"),
      );
    }
    // Contrôle des demandes à part : sa panne ne masque pas celle des passages d'argent (et inversement).
    // Il tourne dans CE worker : un worker à l'arrêt complet ne peut pas s'alerter (supervision Coolify).
    if (await verifierPassageDemandes()) {
      console.warn("[apporteur-crons] passage des demandes : message envoyé (retard ou rétabli)");
    }
  } catch (err) {
    console.error("[apporteur-crons] surveillance des passages en échec :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  }
}

/**
 * Contrôle de la page publique après mise en ligne (PUB-3), derrière `equipe.controle_apres_publication`
 * (éteint par défaut). Ne fait jamais échouer le passage des invitations.
 */
async function passerControlePublication(job: Job<ApporteurCronJobData>): Promise<void> {
  try {
    const { CLES_EQUIPE, interrupteurEquipeActif } = await import("@/server/equipe/interrupteurs");
    if (!(await interrupteurEquipeActif(CLES_EQUIPE.controleApresPublication))) return;
    const { controlerPagesPubliees } = await import("@/lib/equipe/controle-publication");
    const r = await controlerPagesPubliees(new Date());
    if (r.echecs > 0) {
      console.warn(`[apporteur-crons] contrôle des pages publiées : ${r.echecs} échec(s)`);
    }
  } catch (err) {
    console.error("[apporteur-crons] contrôle des pages publiées en échec :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  }
}

async function passerReseau(): Promise<void> {
  const { passerReseauApporteurs } = await import("@/features/apporteurs-reseau/passage-quotidien");
  const r = await passerReseauApporteurs();
  const { erreurs, ...faits } = r;
  // #2464 pt 5 : seul un passage SANS étape en erreur compte comme réussi.
  if (erreurs === 0) await noterReussite("reseau-quotidien");
  if (Object.values(faits).some((n) => n > 0) || erreurs > 0) {
    console.warn(`[apporteur-crons] réseau quotidien : ${JSON.stringify(r)}`);
  }
  // Rappels Telegram des autofactures à virer : isolés, ils ne font jamais échouer le passage.
  try {
    const { passerRappelsPaiements } =
      await import("@/features/apporteurs-reseau/paiement-telegram/rappels");
    await passerRappelsPaiements();
  } catch (err) {
    console.warn(`[apporteur-crons] rappels paiements Telegram : ${nomErreurNeutre(err)}`);
  }
}

async function passerFacturation(): Promise<void> {
  const { passerFacturationApporteurs } =
    await import("@/features/apporteurs-reseau/passage-quotidien");
  const r = await passerFacturationApporteurs();
  const { erreurs, ...faits } = r;
  if (erreurs === 0) await noterReussite("reseau-facturation");
  if (Object.values(faits).some((n) => n > 0) || erreurs > 0) {
    console.warn(`[apporteur-crons] réseau facturation : ${JSON.stringify(r)}`);
  }
  await passerKbisAutomatique();
}

/**
 * Demande de Kbis automatique et relance J+7 (#39, PR 4), au rythme horaire. Isolée : une panne ici
 * ne fait jamais échouer la facturation, et la charge d'erreur ne porte ni adresse ni lien.
 * Interrupteur `APPORTEURS_KBIS_AUTO` (éteint par défaut) lu par le passage lui-même.
 */
async function passerKbisAutomatique(): Promise<void> {
  try {
    const { passerKbisAuto } = await import("@/features/apporteurs-reseau/kbis-auto");
    const r = await passerKbisAuto();
    if (r.suspendu) return;
    if (r.demandes + r.relances + r.registreRevenu + r.erreurs > 0) {
      console.warn(`[apporteur-crons] kbis automatique : ${JSON.stringify(r)}`);
    }
  } catch (err) {
    console.error(
      "[apporteur-crons] kbis automatique en échec :",
      (err as Error)?.name ?? "Erreur",
    );
    // Nom de l'erreur seulement : son message peut citer une adresse ou un lien.
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      undefined,
      erreurNeutre(err, "kbis-auto"),
    );
  }
}

/**
 * Envoi automatique « m'a parlé de vous » (lot 4) : la charge ne porte que l'identifiant de la
 * déclaration. Éteint (`APPORTEURS_CONTACT_AUTO`) : le passage se tait. Seule l'issue est journalisée.
 */
async function passerContactAutoDuJob(job: Job<ApporteurCronJobData>): Promise<void> {
  const id = job.data?.presentationId;
  if (typeof id !== "string" || id.length === 0) return;
  const { passerContactAuto, lienConsoleContactAuto } =
    await import("@/features/apporteurs-reseau/contact-auto");
  const issue = await passerContactAuto(id, new Date(), lienConsoleContactAuto());
  if (issue !== "eteint") console.warn(`[apporteur-crons] envoi automatique : ${issue}`);
}

/** Relevé mensuel : PRÉPARE les relevés du mois précédent et alerte en interne ; n'envoie rien. */
async function passerReleves(): Promise<void> {
  const { passerReleveMensuel } =
    await import("@/features/apporteurs-reseau/releve-mensuel/passage-mensuel");
  const r = await passerReleveMensuel();
  if (r.statut === "ok" && (r.crees > 0 || r.echecs > 0 || r.alerte)) {
    console.warn(`[apporteur-crons] relevé mensuel : ${JSON.stringify(r)}`);
  }
}

/**
 * E-mails écrits à la main dans Zoho (2026-12) : relevé du dossier « Envoyés », rangé dans
 * l'historique des fiches. Éteint par `ZOHO_ENVOYES_SYNC` (le passage se tait alors, sans appel
 * réseau). Le compte rendu ne porte ni adresse, ni objet, ni extrait.
 */
async function passerEnvoyes(): Promise<void> {
  const { passerEnvoyesZoho } = await import("@/features/admin-emails/zoho-envoyes/passage");
  const r = await passerEnvoyesZoho();
  if (r.suspendu) return; // déjà dit par le passage lui-même
  if (r.enregistres > 0 || r.erreurs > 0) {
    console.warn(
      `[zoho-envoyes] ${r.enregistres} e-mail(s) manuel(s) rattaché(s) sur ${r.lus} lu(s)` +
        (r.erreurs > 0 ? ` — ${r.erreurs} erreur(s), reprises au passage suivant` : ""),
    );
  }
}

/**
 * Réponses des contacts du site (lot L5b, 2026-12) : relevé de la boîte Zoho, rangé dans le fil de la
 * demande. Éteint par `CONTACTS_REPONSES_RECUES_ENABLED` (le passage se tait alors, sans appel réseau).
 * Le compte rendu ne porte ni adresse, ni objet, ni texte : des nombres seulement.
 */
async function passerContacts(): Promise<void> {
  const { passerReponsesContacts } =
    await import("@/features/admin-submissions/reponses-entrantes-contact");
  const r = await passerReponsesContacts();
  if (r.suspendu) return; // déjà dit par le passage lui-même
  const { humaines, automatiques } = r.enregistrees;
  if (humaines + automatiques > 0 || r.erreurs > 0) {
    console.warn(
      `[contacts-reponses] ${humaines} réponse(s), ${automatiques} réponse(s) automatique(s), sur ${r.lus} message(s) lu(s)` +
        (r.erreurs > 0 ? ` — ${r.erreurs} erreur(s), reprises au passage suivant` : ""),
    );
  }
}

/**
 * E-mails « non rangés » (2026-12) : inscrit les messages reçus rattachés à aucun dossier. N'envoie rien.
 * Éteint par `EMAILS_NON_RANGES_ENABLED`. En `essai`, chaque passage dit ses nombres ; en marche normale,
 * seulement s'il s'est passé quelque chose. Des nombres seulement : ni adresse, ni objet, ni texte.
 */
async function passerNonRanges(): Promise<void> {
  const { passerEmailsNonRanges } = await import("@/features/emails-non-ranges/releve");
  const r = await passerEmailsNonRanges();
  if (r.suspendu) return; // déjà dit par le passage lui-même
  const dossiers = [r.reception, r.spam];
  const retires = Object.values(r.retires ?? {}).reduce((s, n) => s + n, 0);
  const aDire =
    r.mode === "essai" ||
    retires > 0 ||
    dossiers.some((d) => d && (d.enregistres > 0 || d.illisibles > 0 || d.bloque));
  if (aDire) console.warn(`[emails-non-ranges] ${JSON.stringify(r)}`);
}

/**
 * Lot L4e : sonde de livraison quotidienne (envoi d'un message de contrôle, puis lecture de ses
 * en-têtes). Éteinte par `SONDE_LIVRAISON_ENABLED` : le passage sort alors sans rien lire ni envoyer.
 * Le compte rendu ne porte ni adresse ni objet.
 */
async function passerSonde(): Promise<void> {
  const { passerSondeLivraison } = await import("@/server/email/sonde-livraison");
  const r = await passerSondeLivraison();
  if (r.action !== "rien" && r.action !== "eteint") {
    console.warn(`[sonde-livraison] ${r.action}`);
  }
}

/** DEM-1c : inscrit les reprises à l'échéance de la fenêtre de rappel. Ne contacte personne. */
async function passerReprise(job: Job<ApporteurCronJobData>): Promise<void> {
  // Offres et options d'appel échues (régime appel_v4) : HORS interrupteur, volontairement (une demande déjà promise
  // au client doit toujours revenir à l'équipe). Jamais bloquant, même si le chargement du module échoue.
  try {
    const { passerEcheancesAppel } = await import("@/server/equipe/demandes/echeance-appel");
    const e = await passerEcheancesAppel(new Date());
    if (e.reprises + e.sansOffre + e.repares > 0) {
      console.warn(
        `[demandes-appel] ${e.reprises} échéance(s), ${e.sansOffre} sans offre, ${e.repares} prise(s) en charge réparée(s)`,
      );
    }
    // Erreurs déjà neutres (nom seulement) ; au plus trois par passage pour ne pas inonder Sentry.
    for (const echec of e.echecs.slice(0, 3)) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] passage non terminé :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "demandes-appel"),
    );
  }
  // Rattrapage des e-mails d'appel jamais partis (processus mort entre la transaction et la mise en file). Éteint avec
  // `equipe.garde_demandes`. Jamais bloquant : un échec est signalé (nom seulement) et le passage continue.
  try {
    const { passerRattrapageEmailsAppel } =
      await import("@/server/equipe/demandes/rattrapage-emails-appel");
    // Les abandons sont signalés par le passage lui-même, AVANT l'écriture de leur trace (aucun signalement perdu),
    // avec leur propre plafond ; seuls les échecs ordinaires sont plafonnés ci-dessous.
    const t = await passerRattrapageEmailsAppel(new Date(), undefined, {
      signaler: (echec) =>
        captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec),
    });
    if (t.rattrapes + t.abandons > 0 || t.interrompu) {
      console.warn(
        `[demandes-appel] e-mails d'appel : ${t.rattrapes} remis en file, ${t.abandons} abandonné(s)` +
          (t.interrompu ? " — passage arrêté à sa borne de durée, repris au suivant" : ""),
      );
    }
    for (const echec of t.echecs.slice(0, 3)) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] rattrapage non terminé :", nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "demandes-appel-rattrapage"),
    );
  }
  // Rappel avant la fin de l'offre (A2) : éteint avec `equipe.e_mails_demande_appel`. Jamais bloquant.
  try {
    const { passerRappelsOffreAppel } = await import("@/server/equipe/demandes/rappel-offre-appel");
    const r = await passerRappelsOffreAppel(new Date());
    if (r.mis > 0) console.warn(`[demandes-appel] rappels de fin d'offre : ${r.mis} mis en file`);
    for (const echec of r.echecs.slice(0, 3)) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] rappels de fin d'offre non passés :", nomErreurNeutre(err));
  }
  // Décisions d'examen « maintenu » dont l'e-mail n'est pas parti (A10b) : même interrupteur, essais bornés, aucun doublon.
  try {
    const { rejouerDecisionsMaintenues } =
      await import("@/server/equipe/demandes/decision-maintenue");
    const r = await rejouerDecisionsMaintenues(new Date());
    if (r.rejouees > 0) {
      console.warn(`[demandes-appel] décisions d'examen : ${r.rejouees} remise(s) en file`);
    }
    for (const echec of r.echecs) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] décisions d'examen non rejouées :", nomErreurNeutre(err));
  }
  // Courriers d'examen d'appel clos « non retenu » jamais partis : rejoués (une clé d'envoi par ligne, aucun doublon).
  try {
    const { rejouerCourriersExamen } =
      await import("@/server/equipe/demandes/courrier-examen-defavorable");
    const c = await rejouerCourriersExamen(new Date());
    if (c.envoyes + c.signales > 0) {
      console.warn(
        `[demandes-appel] courriers d'examen : ${c.envoyes} rejoué(s), ${c.signales} signalé(s)`,
      );
    }
    for (const echec of c.echecs.slice(0, 3)) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] courriers d'examen non rejoués :", nomErreurNeutre(err));
  }
  // Examens d'appel sans décision à leur borne : le virement redevient « à faire », l'équipe est alertée une fois.
  try {
    const { passerBornesVersementsEnExamen } =
      await import("@/features/apporteurs-reseau/versements-en-examen");
    const b = await passerBornesVersementsEnExamen(new Date());
    if (b.liberees > 0) {
      console.warn(`[demandes-appel] virements en examen : ${b.liberees} de nouveau à faire`);
    }
    for (const echec of b.echecs.slice(0, 3)) {
      captureWorkerError("apporteur-crons", APPORTEUR_CRONS_QUEUE_NAME, job, echec);
    }
  } catch (err) {
    console.error("[demandes-appel] bornes d'examen non passées :", nomErreurNeutre(err));
  }
  // Alertes internes du régime appel, APRÈS l'échéance et sa réparation : une panne ici n'arrête rien.
  try {
    const { passerAlertesAppel } = await import("@/server/equipe/demandes/alertes-appel");
    const r = await passerAlertesAppel(new Date());
    if (r.envoyees + r.echecs > 0) {
      console.warn(
        `[demandes-appel] alertes : ${r.envoyees} envoyée(s), ${r.echecs} en échec, ${r.replis} repli(s)`,
      );
    }
  } catch (err) {
    console.error("[demandes-appel] alertes non terminées :", nomErreurNeutre(err));
  }
  // Résumé du jour des demandes : jours ouvrés, de 9 h à 12 h (Paris), une fois par jour. APRÈS les alertes d'appel,
  // dans son propre try/catch : une panne ici n'arrête rien. Hors fenêtre, le module ne lit rien.
  try {
    const { passerResumeDuJour } = await import("@/server/equipe/demandes/resume-du-jour");
    const r = await passerResumeDuJour(new Date());
    if (r.statut === "envoye" || r.statut === "repli" || r.statut === "echec") {
      console.warn(`[demandes-resume] ${r.statut}`);
    }
  } catch (err) {
    console.error("[demandes-resume] non terminé :", nomErreurNeutre(err));
  }
  // Régime garde (lot L3) : rappel une heure avant, puis bascule « à appeler par nous ». Éteint par défaut
  // (`equipe.garde_demandes`) : le passage sort sans rien lire. Jamais bloquant pour la reprise habituelle.
  try {
    const { passerGardes } = await import("@/server/equipe/demandes/garde");
    const g = await passerGardes(new Date());
    if (g.rappels + g.reprises > 0) {
      console.warn(`[demandes-garde] ${g.rappels} rappel(s), ${g.reprises} reprise(s)`);
    }
  } catch (err) {
    console.error("[demandes-garde] passage non terminé :", nomErreurNeutre(err));
    // Nom d'étape et nom d'erreur seulement (aucune donnée personnelle). Le passage continue.
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "demandes-garde"),
    );
  }
  const { passerRepriseDemandes } = await import("@/server/equipe/demandes/reprise");
  const r = await passerRepriseDemandes(new Date());
  if (r.reprises > 0) console.warn(`[demandes-reprise] ${r.reprises} demande(s) reprise(s)`);
  // Alertes Telegram (salon Clients) à l'échéance, puis 2 h ouvrées après : jamais bloquantes.
  const { passerAlertesDemandes } = await import("@/server/equipe/demandes/alertes-reprise");
  const a = await passerAlertesDemandes(new Date());
  if (a.reprise + a.nonRecontacte > 0) {
    console.warn(
      `[demandes-reprise] alertes : ${a.reprise} échéance(s), ${a.nonRecontacte} non recontactée(s)`,
    );
  }
  // Fin atteinte sans exception : le passage est « réussi » (surveillé par `verifierPassageDemandes`).
  await noterReussite("demandes-reprise");
}

/** E7b : relances J+2 / J+7 de l'entreprise après une demande faite depuis une page. */
async function passerDemandesPages(): Promise<void> {
  const { passerRelancesDemandesPages } = await import("@/server/equipe/demandes/relances");
  const r = await passerRelancesDemandesPages(new Date());
  if (r.envoyees > 0 || r.arretees > 0) {
    console.warn(
      `[demandes-pages] ${r.envoyees} relance(s) mise(s) en file, ${r.arretees} arrêtée(s)`,
    );
  }
}

async function passerReponses(): Promise<void> {
  const { passerReponsesEntrantes } =
    await import("@/features/commercial-application/reponses-entrantes-apporteur");
  // R6 : une réponse par e-mail arrête les relances d'attente. Injecté ici : le
  // relevé reste hors de Next (la file d'e-mails tire `next-auth`), le worker,
  // lui, charge déjà ce module pour l'archivage automatique.
  const { annulerRelancesLeadApporteur } =
    await import("@/features/commercial-application/relances-lead-apporteur");
  const r = await passerReponsesEntrantes({ annulerRelances: annulerRelancesLeadApporteur });
  if (r.suspendu) return; // déjà dit par le passage lui-même (une fois, pour la config)
  const { humaines, automatiques } = r.enregistrees;
  if (humaines + automatiques > 0 || r.erreurs > 0) {
    console.warn(
      `[apporteur-crons] réponses entrantes : ${humaines} réponse(s) de candidat(s), ` +
        `${automatiques} réponse(s) automatique(s), sur ${r.lus} message(s) lu(s)` +
        (r.erreurs > 0 ? ` — ${r.erreurs} non enregistrée(s), reprises au passage suivant` : ""),
    );
  }
}

let workerInstance: Worker<ApporteurCronJobData> | null = null;

export function startApporteurCronsWorker(): Worker<ApporteurCronJobData> {
  if (workerInstance) return workerInstance;
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) throw new Error("REDIS_URL not set — apporteur-crons-worker cannot start");

  workerInstance = new Worker<ApporteurCronJobData>(APPORTEUR_CRONS_QUEUE_NAME, processJob, {
    connection: { url: redisUrl },
    // 1 : deux passages simultanés liraient le même état avant que l'un ait
    // écrit — le jobId déterministe éviterait le doublon d'envoi, pas le
    // double travail.
    concurrency: 1,
    lockDuration: 120_000,
    removeOnComplete: { count: 50 },
    removeOnFail: { count: 100 },
  });

  workerInstance.on("failed", (job, err) => {
    console.error(`[apporteur-crons-worker] job ${job?.id} failed:`, nomErreurNeutre(err));
    captureWorkerError(
      "apporteur-crons",
      APPORTEUR_CRONS_QUEUE_NAME,
      job,
      erreurNeutre(err, "apporteur-crons"),
    );
  });

  return workerInstance;
}

/**
 * Au démarrage du worker : rejoue UNE fois le passage quotidien du réseau manqué pendant un arrêt
 * (voir `rattrapage-passage-quotidien.ts`). Attend que ce worker écoute. Ne lève jamais : appelée par
 * `void` au démarrage.
 */
export async function rattraperPassageQuotidienSiManque(
  maintenant?: Date,
): Promise<VerdictRattrapage> {
  try {
    await workerInstance?.waitUntilReady();
    const { rattraperPassageQuotidien } =
      await import("@/features/apporteurs-reseau/rattrapage-passage-quotidien");
    return await rattraperPassageQuotidien(maintenant);
  } catch (err) {
    console.warn(`[apporteur-crons] rattrapage du passage quotidien : ${nomErreurNeutre(err)}`);
    return "illisible";
  }
}

export async function stopApporteurCronsWorker(): Promise<void> {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
  }
}
