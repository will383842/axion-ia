/**
 * Qualiopi — Service d'envoi d'emails transactionnels lifecycle (T15).
 *
 * Fonctions exportées :
 *   envoyerConvocation        : cron J-5 (off.9) → qualiopi-convocation
 *                               ⚠️ PAS appelé à la confirmation d'inscription —
 *                               cf. le commentaire de la fonction.
 *   envoyerRappelJ7           : session J-7 → qualiopi-rappel-j7 (par enrollment)
 *   envoyerRappelJ1           : session J-1 → qualiopi-rappel-j1 (par enrollment)
 *                               ⚠️ Le SEUL envoi qui porte le lien de visio
 *                               ENTIER — cf. le commentaire de la fonction.
 *   envoyerSatisfactionJ1     : session réalisée J+1 → qualiopi-satisfaction-j1
 *   envoyerSuiviJ30           : session réalisée J+30 → qualiopi-suivi-j30
 *   envoyerAttestationDisponible : attestation générée → qualiopi-attestation-disponible
 *   notifierAlerteInterne     : alerte système → qualiopi-alerte-interne (équipe interne)
 *
 * Idempotence : clé jobId = `qualiopi-{type}-{entityId}-{dateKey}` pour éviter
 * les doublons en cas de re-scan cron. BullMQ accepte un `jobId` fixe → un seul
 * job en attente par clé (le second add est ignoré si le premier est toujours
 * en pending/active).
 *
 * Stub-aware : si DATABASE_URL inclut "stub.invalid", toute lecture Prisma est
 * short-circuitée par le proxy (renvoie null) → early-exit propre.
 */

import {
  identiteContact,
  SELECT_CONTACT_CLIENT,
} from "@/server/qualiopi/notifications/identite-contact";
import { prisma } from "@/lib/prisma";
import { destinataireAlertesInternes } from "@/lib/destinataires-internes";
import { enqueueEmail } from "@/server/queue/queues";
import { consignesConvocationPourInscription } from "@/server/qualiopi/adaptation/automatique/remises";
import { creerTokenInscription } from "@/server/qualiopi/emargement/token-service";
import { formatLieu, lienVisioRemis } from "@/server/qualiopi/lieu/format-lieu";
// « — présentiel — » dans la phrase, jamais l'énumération brute « presentiel ».
import { libelleModaliteMinuscule } from "@/server/qualiopi/documents/libelles-enumerations";
import { creerAcces } from "@/server/qualiopi/portail/portail-service";
import {
  convocationV2Applique,
  cibleEssaiConvocation,
  etatConvocationV2,
} from "@/server/qualiopi/convocation-v2/interrupteur";
import {
  ACTION_JOURNAL_CONVOCATION_ENVOYEE,
  evaluerBlocageConvocation,
  journaliserRetenue,
} from "@/server/qualiopi/convocation-v2/blocage";
import { modaliteVisio, numeroAcces } from "@/server/qualiopi/convocation-v2/decision";
import {
  assurerPiecesConvocation,
  marquerPiecesEnvoyees,
  type PieceAJoindre,
} from "@/server/qualiopi/convocation-v2/pieces";
import {
  creerQuestionnaire,
  emettreLienQuestionnaire,
} from "@/server/qualiopi/satisfaction/satisfaction-service";
import { AttestationResultat } from "../../../../prisma/generated/client";
import { estInscriptionActive } from "@/server/qualiopi/inscriptions/inscriptions-actives";
import { aucuneHeureSuivie } from "@/server/qualiopi/evaluations/heures-suivies";

// ─────────────────────────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────────────────────────

function isStub(): boolean {
  return Boolean(process.env["DATABASE_URL"]?.includes("stub.invalid"));
}

/** Formate une Date en "DD/MM/YYYY" (affichage email). */
function fmtDate(d: Date | null | undefined): string {
  if (!d) return "—";
  return d.toLocaleDateString("fr-FR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

/** Clé de date quotidienne pour l'idempotence (format YYYYMMDD). */
function dateKey(d: Date): string {
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

/**
 * Retourne un lien portail tokenisé pour le stagiaire.
 *
 * - Réutilise un accès non-révoqué et non-expiré si disponible (idempotent).
 * - Sinon crée un nouvel accès (90 j) via creerAcces.
 * - Fail-soft : si la création échoue, retombe sur la route directe /portail/mon-espace.
 *
 * Format retourné : `${baseUrl}/fr/portail/acces/${token}`
 */
/**
 * Lien d'émargement personnel pour le rappel J-7 — créé SEULEMENT si aucun
 * jeton vivant n'existe pour cette inscription.
 *
 * 🔴 Pourquoi cette prudence : un jeton d'émargement ne se relit jamais (seul
 * son hash est en base) et toute création RÉVOQUE le précédent (index unique
 * partiel). Créer aveuglément ici tuerait donc un lien déjà distribué — par la
 * console (« Émettre les liens ») ou par un envoi précédent — et le stagiaire
 * cliquerait un lien mort le jour de la session. La règle : l'e-mail n'inclut
 * un lien QUE s'il est le premier à en mettre un en circulation ; sinon il
 * n'en parle pas (le lien existant reste le seul valide).
 *
 * Fail-soft assumé : si la session n'a pas ses journées confirmées
 * (`TokenEmargementError`), le rappel part SANS lien plutôt que de ne pas
 * partir — retenir un rappel J-7 casserait l'obligation d'information, et la
 * console signale déjà les journées non confirmées à l'admin.
 */
async function getLienEmargementSiPremier(
  enrollmentId: string,
  dateFinSession: Date,
  baseUrl: string,
  /**
   * Adresse du stagiaire — le jeton lui est LIÉ (ADR 0048 §4.1). Obligatoire :
   * un lien émis sans destinataire ne serait rattaché à personne.
   */
  destinataireEmail: string,
): Promise<{ url: string; tokenId: string } | null> {
  try {
    const actif = await prisma.emargementToken.findFirst({
      where: { enrollmentId, revokedAt: null, expiresAt: { gt: new Date() } },
      select: { id: true },
    });
    if (actif) return null;
    const { token, tokenId } = await creerTokenInscription({
      enrollmentId,
      dateFinSession,
      destinataireEmail,
    });
    return { url: `${baseUrl}/fr/portail/emarger/${token}`, tokenId };
  } catch {
    return null;
  }
}

/**
 * Marque REMIS le jeton joint à un rappel dont l'e-mail vient d'être accepté.
 *
 * 🔴 2026-09-15 — le lien joint au rappel J-7 ou de la veille restait
 * `envoyeAt = NULL`. Pour le passage horaire `liens-emargement-j0`, c'était un
 * lien « fabriqué, jamais envoyé » : il le réémettait, donc le RÉVOQUAIT, et le
 * stagiaire recevait deux liens pour la même séance, le premier mort.
 *
 * Posée APRÈS l'acceptation par la file, jamais avant — même doctrine que
 * `envoi-liens.ts`. Et fail-soft : l'e-mail est parti, une marque non posée ne
 * doit pas transformer un envoi réussi en échec (le seul coût est un envoi de
 * plus au jour J, visible).
 */
/**
 * Révoque le jeton joint à un rappel que la file a REFUSÉ (hors validation).
 *
 * 🔴 Relecture #1096 — laissé vivant, ce jeton n'était entre les mains de
 * personne mais se lisait « fabriqué aujourd'hui » pour le passage horaire du
 * jour J, qui le protégeait comme un QR de salle. Un rappel de la veille tardif
 * (session créée le matin pour l'après-midi) privait ainsi le stagiaire de son
 * lien jusqu'au lendemain. Garé en validation, le message garde son lien : on
 * n'y touche pas.
 */
async function revoquerLienNonParti(tokenId: string, contexte: string): Promise<void> {
  try {
    await prisma.emargementToken.updateMany({
      where: { id: tokenId, envoyeAt: null, revokedAt: null },
      data: { revokedAt: new Date(), revokedMotif: `${contexte} non parti — lien jamais remis` },
    });
  } catch (err) {
    console.error(
      `[${contexte}] jeton ${tokenId} non parti et non révoqué :`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

async function marquerLienRemis(tokenId: string, contexte: string): Promise<void> {
  try {
    await prisma.emargementToken.update({ where: { id: tokenId }, data: { envoyeAt: new Date() } });
  } catch (err) {
    console.error(
      `[${contexte}] jeton ${tokenId} REMIS mais non marqué — le passage du jour J pourra le réémettre :`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * Le lieu, en clé FACULTATIVE : omise quand il est inconnu. L'ancienne valeur de
 * repli « Voir convocation » est retirée : dans une convocation, elle renvoyait
 * à elle-même.
 */
function lieuSiConnu(session: Parameters<typeof formatLieu>[0]): { lieu?: string } {
  const lieu = formatLieu(session);
  return lieu ? { lieu } : {};
}

async function getOrCreatePortailLien(traineeId: string, baseUrl: string): Promise<string> {
  return (await getOrCreatePortailAcces(traineeId, baseUrl)).lien;
}

/** Le lien ET l'identifiant de l'accès émis (L05 : le numéro d'accès en est dérivé). */
async function getOrCreatePortailAcces(
  traineeId: string,
  baseUrl: string,
): Promise<{ lien: string; accesId: string | null }> {
  const fallback = `${baseUrl}/fr/portail/mon-espace`;
  try {
    // 🔴 2026-08-19 (`D4-4-A`) — cette fonction relisait le jeton d'un accès
    // encore valide pour reconstruire le lien. Ce n'est plus possible, et ce
    // n'était pas souhaitable : `portail_acces` ne stocke plus qu'un SHA-256.
    //
    // Émettre un accès neuf par envoi est d'ailleurs le meilleur des deux
    // comportements. Avec le recyclage, un SEUL e-mail intercepté valait un
    // accès permanent, et révoquer cet accès coupait d'un coup tous les liens
    // déjà envoyés au même stagiaire. Un accès par envoi se révoque isolément.
    const { id, token } = await creerAcces(traineeId);
    return { lien: `${baseUrl}/fr/portail/acces/${token}`, accesId: id ?? null };
  } catch {
    return { lien: fallback, accesId: null };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerConvocation
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie la convocation officielle au stagiaire. Idempotent : jobId fixe par
 * enrollmentId.
 *
 * ── Ce que cet e-mail transmet, exactement ───────────────────────────────────
 *
 * AUCUNE pièce jointe : il porte le lien personnel vers l'espace stagiaire,
 * qui délivre programme, règlement intérieur, livret d'accueil et questionnaire
 * de positionnement. Le PDF de convocation
 * (documents/templates/convocation.tsx) dit désormais exactement cela — il
 * annonçait auparavant des documents « transmis avec cette convocation », ce
 * qui était faux. Les deux textes sont solidaires : si l'on retire un jour
 * `lienPortail` du payload, ou si l'on attache réellement les fichiers, il faut
 * rectifier le gabarit PDF dans le même geste.
 *
 * ── 🔴 Pourquoi ce gabarit n'a JAMAIS été déclenché (audit blanc 2026-08-15) ──
 *
 * Zéro envoi sur 98 e-mails et 11 gabarits utilisés, tous dossiers confondus.
 * Le seul appelant est le cron `formation-crons.convocation-j5`
 * (queue/workers/qualiopi-formation-crons-worker.ts), qui ne retient que les
 * sessions `planifiee` dont `dateDebut` tombe dans [now+4,5 j ; now+5,5 j] au
 * passage quotidien de 08:00 UTC. Deux conséquences :
 *
 *   1. `enrollTraineeAction` (actions/qualiopi/enrollments.ts) N'APPELLE PAS
 *      cette fonction — contrairement à ce qu'annonçait l'en-tête du fichier.
 *      Rien ne part à la confirmation de l'inscription.
 *   2. Le cron ne rattrape RIEN : une inscription enregistrée à moins de 5
 *      jours de la session — le cas d'un premier dossier réel — n'a plus aucune
 *      fenêtre, et le stagiaire ne reçoit jamais de convocation.
 *
 * Le chaînon manquant est donc un appel au point de confirmation d'inscription,
 * et/ou un rattrapage dans le cron pour les enrollments créés après J-5. Les
 * deux fichiers concernés sont hors du périmètre de ce correctif : ne pas
 * câbler à l'aveugle depuis ici.
 */
export async function envoyerConvocation(enrollmentId: string): Promise<boolean> {
  if (isStub()) return false;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      // Chantier QNC, L04 — les consignes d'aménagement de la convocation.
      adaptationsRealisees: true,
      // Chantier QNC, L05 — la cible d'essai et l'employeur (copie à l'entreprise).
      estTestInterne: true,
      clientId: true,
      trainee: { select: { id: true, email: true, nom: true, prenom: true } },
      session: {
        select: {
          id: true,
          estTestInterne: true,
          interEntreprises: true,
          clientId: true,
          numero: true,
          titreSession: true,
          dateDebut: true,
          dateFin: true,
          modalite: true,
          lieuType: true,
          lieuIntitule: true,
          lieuAdresse: true,
          lieuCodePostal: true,
          lieuVille: true,
          lieuSalle: true,
          lieuVisioUrl: true,
        },
      },
    },
  });

  if (!enrollment) return false;

  const { trainee, session } = enrollment;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";

  // Chantier QNC, L05 (`qualiopi.convocation_v2.actif`) — la convocation v2 :
  // retenue tant que la convention n'est pas signée ou qu'un besoin d'adaptation
  // n'est pas traité ; pièces produites AVANT l'envoi et jointes en PDF.
  // Éteint, ou hors banc d'essai en `essai` : rien de tout cela ne s'exécute.
  //
  // ⚠️ AVANT la création du lien portail : une convocation retenue ne doit pas
  // semer un accès par passage du cron.
  const etatV2 = await etatConvocationV2();
  const v2 =
    etatV2 !== "eteint" &&
    convocationV2Applique(
      etatV2,
      cibleEssaiConvocation(
        { estTestInterne: enrollment.estTestInterne === true },
        { estTestInterne: session.estTestInterne === true },
      ),
    );
  let piecesV2: readonly PieceAJoindre[] = [];
  if (v2) {
    const blocage = await evaluerBlocageConvocation(enrollmentId);
    if (blocage === null) return false;
    if (!blocage.decision.autorisee) {
      await journaliserRetenue(enrollmentId, blocage.decision.motifs, blocage.essai);
      console.error(
        `[convocation] RETENUE — inscription ${enrollmentId} : ${blocage.decision.motifs.join(", ")} ` +
          `(reste candidate au rattrapage)`,
      );
      return false;
    }
    const pieces = await assurerPiecesConvocation({
      enrollmentId,
      sessionId: session.id,
      traineeId: trainee.id,
    });
    if (!pieces.ok) {
      console.error(
        `[convocation] NON ENVOYÉE — inscription ${enrollmentId} : ${pieces.motif} ` +
          `(reste candidate au rattrapage)`,
      );
      return false;
    }
    piecesV2 = pieces.pieces;
  }

  const { lien: lienPortail, accesId } = await getOrCreatePortailAcces(trainee.id, baseUrl);

  // La convocation ATTESTE que les documents sont accessibles « par le lien
  // personnel qui vous est adressé par courriel avec cette convocation ». Si la
  // création du jeton échoue, `getOrCreatePortailLien` retombe EN SILENCE sur la
  // route nue /portail/mon-espace, qui refuse l'accès faute de session : la
  // pièce affirmerait alors ce que l'e-mail ne tient pas.
  //
  // On laisse malgré tout PARTIR la convocation — la retenir romprait
  // l'obligation d'information (indicateur 9) alors que la page de refus offre
  // une demande d'accès — mais le défaut est journalisé, jamais deviné.
  if (lienPortail === `${baseUrl}/fr/portail/mon-espace`) {
    console.error(
      `[notifications] convocation: aucun lien portail personnel pour le stagiaire ${trainee.id} ` +
        `(inscription ${enrollmentId}) — la convocation part avec un lien d'accès NON personnalisé, ` +
        `alors que le PDF annonce un accès direct aux documents`,
    );
  }

  // Chantier QNC, L04 (`qualiopi.adaptation.actif`) — les mesures retenues
  // rejoignent la convocation. Éteint, ou sans mesure : rien ne change.
  const amenagements = await consignesConvocationPourInscription(
    enrollment.id,
    enrollment.adaptationsRealisees,
  );

  // L05 — ce que la v2 ajoute au courriel : le lien et l'outil de visio (le lien
  // arrive par ici et non sur la pièce archivée, ADR 0048 §4.1), le numéro de
  // l'accès, la liste des pièces jointes.
  const payloadV2 = v2 ? payloadConvocationV2(session, piecesV2, accesId) : {};

  const envoi = await enqueueEmail(
    "qualiopi-convocation",
    trainee.email,
    "fr",
    {
      ...(amenagements !== null ? { amenagements } : {}),
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
      prenom: trainee.prenom,
      titreFormation: session.titreSession,
      dateDebut: fmtDate(session.dateDebut),
      dateFin: fmtDate(session.dateFin),
      ...lieuSiConnu(session),
      modalite: libelleModaliteMinuscule(session.modalite),
      numeroSession: session.numero,
      lienPortail,
      ...payloadV2,
    },
    // 🔴 Clé de DATE, comme rappel-j7 / satisfaction-j1 / suivi-j30. La
    // convocation etait le seul envoi a ne pas en porter, alors qu'elle est le
    // seul a porter une obligation reglementaire (ind. 9). Sans elle, la
    // deduplication BullMQ expire au min(7 jours, 1 000 jobs) et un second
    // envoi redevient possible sans que rien ne le dise.
    {
      jobId: `qualiopi-convocation-${enrollmentId}-${dateKey(session.dateDebut)}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "Enrollment",
      entityId: enrollmentId,
      ...(v2 && piecesV2.length > 0
        ? {
            attachments: piecesV2.map((p) => ({
              filename: p.nomFichier,
              r2Key: p.r2Key,
              contentType: "application/pdf",
            })),
          }
        : {}),
    },
  );

  // 🔴 ÉTAT, et non fenêtre de date. C'est cette colonne qui rend le cron
  // rattrapant : tant qu'elle est nulle, l'inscription reste candidate.
  //
  // 🔴 2026-08-19 (constat `D5-3-01`) — la valeur de retour d'`enqueueEmail`
  // N'ÉTAIT PAS LUE, et la date était posée quoi qu'il arrive.
  //
  // Le commentaire d'origine disait l'intention juste — « posée APRÈS l'enqueue,
  // poser avant ferait mentir la colonne si la file est indisponible » — et se
  // trompait sur le MÉCANISME : il supposait que l'échec lèverait. Or
  // `enqueueEmail` ne lève pas, elle RETOURNE `{ enqueued: false }`
  // (`queues.ts:742`) quand la file est absente, et
  // `{ enqueued: false, garePourValidation: true }` (`:768`) quand une règle
  // `EmailAutomationSetting` gare l'envoi en corbeille.
  //
  // Dans les deux cas, poser la date écarte l'inscription DÉFINITIVEMENT du
  // rattrapage : le stagiaire ne reçoit rien, la base affirme le contraire, et
  // l'indicateur 9 repose sur un horodatage qui atteste d'un geste jamais
  // accompli. C'est la reconstitution littérale de l'incident « aucune
  // convocation jamais envoyée en production ».
  //
  // ⚠️ `garePourValidation` compte comme NON ENVOYÉ. L'e-mail partira peut-être,
  // après approbation humaine — mais il n'est pas parti. Le cron doit rester en
  // mesure de le reprendre.
  if (!envoi.enqueued) {
    console.error(
      `[convocation] NON ENVOYÉE — inscription ${enrollmentId} laissée candidate au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }

  const instantEnvoi = new Date();
  await prisma.enrollment.update({
    where: { id: enrollmentId },
    data: { convocationEnvoyeeAt: instantEnvoi },
  });

  if (v2) {
    await tracerEnvoiV2({
      enrollmentId,
      pieces: piecesV2,
      accesId,
      instant: instantEnvoi,
      essai: enrollment.estTestInterne === true || session.estTestInterne === true,
    });
    await envoyerCopieEntreprise({
      enrollmentId,
      // 🔴 Relecture 2 (#1582) — en inter, un participant sans employeur n'est PAS
      // copié au client de la session (même règle que `conventionSigneePourInscription`).
      clientId: enrollment.clientId ?? (session.interEntreprises ? null : session.clientId) ?? null,
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
      session,
      pieces: piecesV2,
    });
  }
  return true;
}

/** Pure : ce que la v2 ajoute au payload du courriel. */
function payloadConvocationV2(
  session: { modalite: string; lieuVisioUrl?: string | null },
  pieces: readonly PieceAJoindre[],
  accesId: string | null,
): Record<string, unknown> {
  const distanciel = session.modalite === "distanciel" || session.modalite === "hybride";
  const visio = distanciel ? modaliteVisio(lienVisioRemis(session)) : null;
  return {
    piecesJointes: pieces.map((p) => libellePiece(p.type)),
    ...(visio !== null
      ? {
          outilVisio: visio.outil,
          ...(visio.lien !== null ? { lienVisio: visio.lien } : {}),
          ...(visio.mentionLien !== null ? { mentionLienVisio: visio.mentionLien } : {}),
        }
      : {}),
    ...(accesId !== null ? { numeroAcces: numeroAcces(accesId) } : {}),
  };
}

function libellePiece(type: PieceAJoindre["type"]): string {
  switch (type) {
    case "convocation":
      return "convocation";
    case "programme":
      return "programme de formation";
    case "reglement_interieur":
      return "règlement intérieur";
    case "livret_accueil":
      return "livret d'accueil";
  }
}

/**
 * L05 — APRÈS l'envoi accepté par la file : `envoye_at` sur chaque pièce jointe,
 * et UNE ligne de journal, celle du courriel au stagiaire (destinataire, canal et
 * accès remis). La copie à l'entreprise est tracée par la corbeille de validation
 * (`email_outbox`) puis `email_logs`, pas ici. Fail-soft : le courriel est parti,
 * un défaut de trace ne doit ni le défaire ni le faire renvoyer — il se dit.
 */
async function tracerEnvoiV2(input: {
  enrollmentId: string;
  pieces: readonly PieceAJoindre[];
  /** L'accès dont le numéro a été remis au stagiaire (le J-7 en crée un autre). */
  accesId: string | null;
  instant: Date;
  essai: boolean;
}): Promise<void> {
  try {
    await marquerPiecesEnvoyees(
      input.pieces.map((p) => p.documentId),
      input.instant,
    );
    await prisma.activityLog.create({
      data: {
        action: ACTION_JOURNAL_CONVOCATION_ENVOYEE,
        targetType: "Enrollment",
        targetId: input.enrollmentId,
        changes: {
          documents: input.pieces.map((p) => ({ id: p.documentId, numero: p.numero })),
          destinataire: "stagiaire",
          canal: "email",
          accesId: input.accesId,
          essai: input.essai,
        },
        createdAt: input.instant,
      },
    });
  } catch (err) {
    console.error(
      `[convocation] ENVOYÉE mais non tracée (inscription ${input.enrollmentId}) :`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

/**
 * L05 — la copie à l'entreprise, AUTOMATIQUE dès que la v2 s'applique (décision de
 * Will, 17/10 : plus de réglage propre ; l'appelant ne l'appelle que sous `if (v2)`).
 * Ni lien personnel, ni aménagements (donnée de santé), ni détail d'adaptation :
 * la convocation et le programme seulement. Elle
 * passe TOUJOURS par la corbeille de validation (ordre permanent de Will : rien ne
 * part à un client sans sa validation). Son échec ne retient ni ne défait rien.
 */
async function envoyerCopieEntreprise(input: {
  enrollmentId: string;
  clientId: string | null;
  stagiairePrenomNom: string;
  session: {
    titreSession: string;
    dateDebut: Date;
    dateFin: Date;
    modalite: string;
    numero: string;
    lieuType?: unknown;
  } & Parameters<typeof formatLieu>[0];
  pieces: readonly PieceAJoindre[];
}): Promise<void> {
  try {
    if (input.clientId === null) return;
    const client = await prisma.client.findUnique({
      where: { id: input.clientId },
      select: { contactEmail: true },
    });
    const destinataire = client?.contactEmail?.trim();
    if (!destinataire) return;
    const jointes = input.pieces.filter((p) => p.type === "convocation" || p.type === "programme");
    const copie = await enqueueEmail(
      "qualiopi-convocation",
      destinataire,
      "fr",
      {
        copieEntreprise: true,
        stagiairePrenomNom: input.stagiairePrenomNom,
        titreFormation: input.session.titreSession,
        dateDebut: fmtDate(input.session.dateDebut),
        dateFin: fmtDate(input.session.dateFin),
        ...lieuSiConnu(input.session),
        modalite: libelleModaliteMinuscule(input.session.modalite as never),
        numeroSession: input.session.numero,
        piecesJointes: jointes.map((p) => libellePiece(p.type)),
      },
      {
        jobId: `qualiopi-convocation-copie-${input.enrollmentId}-${dateKey(input.session.dateDebut)}`,
        entityType: "Enrollment",
        entityId: input.enrollmentId,
        clientId: input.clientId,
        exigerValidation: true,
        attachments: jointes.map((p) => ({
          filename: p.nomFichier,
          r2Key: p.r2Key,
          contentType: "application/pdf",
        })),
      },
    );
    // Le retour est LU (garde « le retour d'enqueueEmail ne se jette pas ») : une copie
    // garée en validation n'est pas une copie partie, et ne retient rien.
    if (!copie.enqueued && copie.garePourValidation !== true) {
      console.error(
        `[convocation] copie entreprise NON mise en file (inscription ${input.enrollmentId})`,
      );
    }
  } catch (err) {
    console.error(
      `[convocation] copie entreprise non préparée (inscription ${input.enrollmentId}) :`,
      err instanceof Error ? err.message : String(err),
    );
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerRappelJ7
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie un rappel J-7 à tous les stagiaires inscrits à une session.
 * Idempotent : jobId = qualiopi-rappel-j7-{enrollmentId}-{dateKey(dateDebut)}.
 */
/**
 * 🔴 `D5-1-C1` (2026-08-20) — POURQUOI CES FONCTIONS RENDENT UN BOOLÉEN.
 *
 * `enqueueEmail` NE LÈVE PAS quand l'envoi échoue : elle RETOURNE
 * `{ enqueued: false }` si la file est absente, et
 * `{ enqueued: false, garePourValidation: true }` si une règle
 * `EmailAutomationSetting` gare le message en corbeille de validation.
 *
 * Ces six fonctions rendaient `Promise<void>`. L'appelant — les crons de
 * `qualiopi-formation-crons-worker.ts` — posait donc la date d'envoi
 * (`envoyeAt`, `relanceCount`) dès que l'appel ne levait pas, c'est-à-dire
 * TOUJOURS. Le destinataire ne recevait rien, la base affirmait le contraire,
 * et le filtre `envoyeAt: null` du cron l'écartait ensuite DÉFINITIVEMENT du
 * rattrapage.
 *
 * 🔑 C'est la reconstitution littérale de l'incident « aucune convocation jamais
 * envoyée en production ». `envoyerConvocation` a été corrigée le 2026-08-19 ;
 * les six autres portaient le même défaut, et la même conséquence.
 *
 * ⚠️ `garePourValidation` compte comme NON ENVOYÉ. Le message partira peut-être,
 * après approbation humaine — mais il n'est pas parti. Le cron doit rester en
 * mesure de le reprendre.
 *
 * Le contrat est donc : `true` = remis à la file, la trace peut être écrite.
 * `false` = rien n'est parti, l'appelant NE DOIT PAS écrire la trace.
 */
export async function envoyerRappelJ7(sessionId: string): Promise<boolean> {
  if (isStub()) return false;

  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      numero: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      modalite: true,
      lieuType: true,
      lieuIntitule: true,
      lieuAdresse: true,
      lieuCodePostal: true,
      lieuVille: true,
      lieuSalle: true,
      lieuVisioUrl: true,
      enrollments: {
        where: { statut: { in: ["planifiee", "presente"] } },
        select: {
          id: true,
          trainee: { select: { id: true, email: true, nom: true, prenom: true } },
        },
      },
    },
  });

  if (!session) return false;

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const dk = dateKey(session.dateDebut);

  // 🔴 2026-08-24 — DEUX DÉFAUTS DANS CETTE BOUCLE, ET LE SECOND ANNULAIT LE PREMIER.
  //
  //   1. `return false` au premier enqueue en échec ABANDONNAIT les stagiaires
  //      suivants. Sur une session de dix, un message garé en corbeille pour le
  //      premier privait les neuf autres de leur rappel — et le journal ne
  //      nommait qu'une session, pas neuf personnes.
  //   2. `return true` en sortie de boucle ignorait les échecs attrapés par le
  //      `catch` : une session dont trois envois avaient levé rendait `true`,
  //      et l'appelant en concluait un succès.
  //
  // On parcourt donc TOUS les inscrits, on retient l'échec, et on ne rend `true`
  // que si chacun a bien été remis à la file.
  //
  // ⚠️ Repasser n'envoie rien deux fois : le `jobId` est dérivé de la date de
  // DÉBUT de session (`dk`), pas du jour courant. Ceux qui ont déjà reçu leur
  // message sont dédoublonnés par la file.
  let tousPartis = true;

  for (const enrollment of session.enrollments) {
    const { trainee } = enrollment;
    try {
      const lienPortail = await getOrCreatePortailLien(trainee.id, baseUrl);
      // Lien de signature de présence — demandé par Will (2026-07-31) : compter
      // sur le formateur pour distribuer les liens en salle, c'est un oubli
      // garanti à l'échelle. Chaque stagiaire reçoit le sien D'AVANCE ; le mode
      // groupe de l'espace formateur reste le filet en salle.
      const lienEmargement = await getLienEmargementSiPremier(
        enrollment.id,
        session.dateFin,
        baseUrl,
        trainee.email,
      );
      const envoi = await enqueueEmail(
        "qualiopi-rappel-j7",
        trainee.email,
        "fr",
        {
          stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
          prenom: trainee.prenom,
          titreFormation: session.titreSession,
          dateDebut: fmtDate(session.dateDebut),
          dateFin: fmtDate(session.dateFin),
          ...lieuSiConnu(session),
          modalite: libelleModaliteMinuscule(session.modalite),
          numeroSession: session.numero,
          lienPortail,
          ...(lienEmargement !== null ? { lienEmargement: lienEmargement.url } : {}),
        },
        {
          jobId: `qualiopi-rappel-j7-${enrollment.id}-${dk}`,
          // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
          // atterrit dans `email_logs` sans dire QUI il concerne.
          entityType: "Enrollment",
          entityId: enrollment.id,
        },
      );
      if (!envoi.enqueued) {
        console.error(
          `[rappel-j7] NON ENVOYÉ — session ${sessionId}, inscription ${enrollment.id} ` +
            "laissée candidate au rattrapage" +
            (envoi.garePourValidation === true
              ? " (e-mail garé en corbeille de validation)"
              : " (file de messages indisponible)"),
        );
        if (lienEmargement !== null && envoi.garePourValidation !== true) {
          await revoquerLienNonParti(lienEmargement.tokenId, "rappel-j7");
        }
        // `continue`, PAS `return` : les inscrits suivants ont droit à leur rappel.
        tousPartis = false;
        continue;
      }
      if (lienEmargement !== null) await marquerLienRemis(lienEmargement.tokenId, "rappel-j7");
    } catch (err) {
      // Fail-soft PAR STAGIAIRE : une erreur ne bloque pas les autres. Mais elle
      // compte — la session reste candidate au rattrapage.
      tousPartis = false;
      console.error(
        `[notifications] rappel-j7: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // Une session sans inscrit n'a personne à prévenir : ne rien attester. Elle
  // reste candidate, et le journal quotidien la nomme — c'est un écart à traiter
  // (session planifiée à J-7 sans aucun stagiaire), pas un envoi réussi.
  if (session.enrollments.length === 0) {
    console.error(
      `[rappel-j7] session ${sessionId} SANS INSCRIT à J-7 — aucun rappel à ` +
        "envoyer, aucune trace posée",
    );
    return false;
  }

  // 🔑 LA TRACE — ET SEULEMENT SI TOUT EST PARTI.
  //
  // C'est elle qui rend le rappel PROUVABLE devant un certificateur, et qui
  // permet au cron de sélectionner sur l'ÉTAT plutôt que sur une fenêtre de
  // dates. Avant le 2026-08-24 aucune colonne n'existait : rien ne permettait
  // d'affirmer qu'un rappel était parti, ni de mesurer combien manquaient.
  //
  // Écrite ICI, dans la fonction, et non chez l'appelant — c'est le patron
  // d'`envoyerConvocation` : aucun appelant ne peut alors décider de mentir.
  if (tousPartis) {
    await prisma.trainingSession.update({
      where: { id: sessionId },
      data: { rappelJ7EnvoyeAt: new Date() },
    });
  }
  return tousPartis;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerRappelJ1  (ADR 0048 §4.3)
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Un rappel de la veille est-il DÉJÀ parti pour cette inscription ?
 *
 * 🔴 L'idempotence de ce rappel ne peut pas reposer sur la seule déduplication
 * BullMQ, et c'est la conséquence directe du calendrier retenu : le cron est
 * HORAIRE sur une fenêtre de 30 h, donc la même inscription se représente une
 * trentaine de fois. BullMQ dédoublonne bien sur `jobId`, mais sa rétention
 * expire au min(7 jours, 1 000 jobs) — une purge Redis ou une journée chargée
 * suffirait à faire repartir le message, et un stagiaire recevrait trente fois
 * « c'est demain ».
 *
 * On lit donc la trace DURABLE : `email_logs` porte une ligne par `jobId` dès
 * l'enfilage (`journaliserEnAttente`), et cette ligne survit à Redis. C'est
 * aussi, accessoirement, la seule chose qui prouve devant un certificateur que
 * le rappel est parti — ce qui évite d'ajouter une colonne de plus à
 * `TrainingSession` pour redire ce que le journal dit déjà.
 *
 * ⚠️ Une ligne en ÉCHEC compte comme « déjà parti » : on ne relance pas. C'est
 * le comportement de tous les autres rappels (le `jobId` stable les dédoublonne
 * de la même façon), et l'échec est visible ailleurs — `verifierSanteEmails()`
 * lit ce même journal. Réessayer ici sans compteur ferait boucler à l'heure sur
 * une adresse morte.
 */
async function rappelJ1DejaParti(jobId: string): Promise<boolean> {
  try {
    const ligne = await prisma.emailLog.findFirst({ where: { jobId }, select: { id: true } });
    return ligne !== null;
  } catch (err) {
    // Base momentanément muette : on NE bloque PAS le rappel. Un doublon est
    // désagréable ; une absence la veille d'une session à distance est un trou
    // dans la preuve d'assiduité. Le déséquilibre des deux fautes commande le
    // repli.
    console.error(
      "[rappel-j1] journal illisible, envoi maintenu (risque de doublon assumé) :",
      err instanceof Error ? err.message : String(err),
    );
    return false;
  }
}

/**
 * Rappel de la VEILLE au stagiaire — et il porte la manière d'ENTRER.
 *
 * 🔴 ADR 0048 §4.3. `formateur-rappel-j1` existait, `qualiopi-rappel-j7`
 * existait, il n'y avait AUCUN `qualiopi-rappel-j1` : le participant n'était
 * plus recontacté entre J-7 et la séance.
 *
 * En présentiel, l'oubli se rattrape — la personne est attendue quelque part,
 * on l'appelle. À distance, un participant qui oublie NE MANQUE À PERSONNE
 * jusqu'à ce que la séance soit finie, et son absence devient un trou dans la
 * preuve d'assiduité. Le rappel de la veille est donc une exigence du
 * distanciel, pas un confort.
 *
 * 🔑 CE QU'IL PORTE ET QUE RIEN D'AUTRE NE PORTAIT : le lien de connexion
 * ENTIER. La convocation, elle, continue de n'en montrer que l'hôte via
 * `formatLieu` — c'est une pièce archivée, réexpédiée, versée au dossier de
 * contrôle, et un lien qui vaut clé d'accès n'y a pas sa place. Ce rappel-ci
 * n'est archivé nulle part et s'adresse à UNE personne : c'est le canal qui
 * devait faire exception, et qui n'existait pas.
 *
 * Contrat de retour identique à `envoyerRappelJ7` : `true` seulement si CHAQUE
 * inscrit a été remis à la file (ou l'avait déjà été).
 */
export async function envoyerRappelJ1(sessionId: string): Promise<boolean> {
  if (isStub()) return false;

  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      numero: true,
      titreSession: true,
      dateDebut: true,
      dateFin: true,
      modalite: true,
      lieuType: true,
      lieuIntitule: true,
      lieuAdresse: true,
      lieuCodePostal: true,
      lieuVille: true,
      lieuSalle: true,
      lieuVisioUrl: true,
      enrollments: {
        where: { statut: { in: ["planifiee", "presente"] } },
        select: {
          id: true,
          trainee: { select: { id: true, email: true, nom: true, prenom: true } },
        },
      },
    },
  });

  if (!session) return false;

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  // Clé de DATE, comme rappel-j7 / satisfaction-j1 / suivi-j30 : dérivée de la
  // date de DÉBUT de session, jamais du jour courant. Trente passages horaires
  // produisent donc trente fois la même clé.
  const dk = dateKey(session.dateDebut);
  const lienVisio = lienVisioRemis(session);

  // 🔑 L'ÉCART QU'IL FAUT NOMMER PLUTÔT QUE DE RETENIR LE MESSAGE.
  //
  // Une session à distance sans lien ne devrait plus exister : `creerTokenInscription`
  // la refuse à l'émission des liens de signature (ADR 0048 §4.2). Mais rien
  // n'oblige un admin à être passé par là, et retenir le rappel priverait les
  // stagiaires de tout — y compris de la date. On envoie, et on écrit l'écart.
  if (session.lieuType === "distanciel" && lienVisio === null) {
    console.error(
      `[rappel-j1] ÉCART — session ${sessionId} est à DISTANCE et ne porte aucun lien de ` +
        "connexion utilisable : le rappel part sans manière d'entrer. Renseignez " +
        "« Lien de visioconférence » sur la session.",
    );
  }

  let tousPartis = true;

  for (const enrollment of session.enrollments) {
    const { trainee } = enrollment;
    const jobId = `qualiopi-rappel-j1-${enrollment.id}-${dk}`;
    try {
      // Déjà parti : ce n'est ni un succès à recompter, ni un échec. On passe.
      if (await rappelJ1DejaParti(jobId)) continue;

      const lienPortail = await getOrCreatePortailLien(trainee.id, baseUrl);
      const lienEmargement = await getLienEmargementSiPremier(
        enrollment.id,
        session.dateFin,
        baseUrl,
        trainee.email,
      );
      const envoi = await enqueueEmail(
        "qualiopi-rappel-j1",
        trainee.email,
        "fr",
        {
          stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
          prenom: trainee.prenom,
          titreFormation: session.titreSession,
          dateDebut: fmtDate(session.dateDebut),
          dateFin: fmtDate(session.dateFin),
          ...lieuSiConnu(session),
          modalite: libelleModaliteMinuscule(session.modalite),
          numeroSession: session.numero,
          lienPortail,
          // Les deux liens ne sont posés QUE s'ils existent : le gabarit
          // arbitre son budget de liens sur leur présence, et un `undefined`
          // explicite vaut mieux qu'une chaîne vide qui rendrait un `href=""`.
          ...(lienVisio !== null ? { lienVisio } : {}),
          ...(lienEmargement !== null ? { lienEmargement: lienEmargement.url } : {}),
        },
        {
          jobId,
          entityType: "Enrollment",
          entityId: enrollment.id,
        },
      );
      if (!envoi.enqueued) {
        console.error(
          `[rappel-j1] NON ENVOYÉ — session ${sessionId}, inscription ${enrollment.id} ` +
            "laissée candidate au rattrapage" +
            (envoi.garePourValidation === true
              ? " (e-mail garé en corbeille de validation)"
              : " (file de messages indisponible)"),
        );
        // `continue`, PAS `return` : le correctif du 2026-08-24 avait constaté
        // qu'un premier échec privait les neuf autres de leur rappel — et que
        // le journal ne nommait qu'une session, pas neuf personnes.
        if (lienEmargement !== null && envoi.garePourValidation !== true) {
          await revoquerLienNonParti(lienEmargement.tokenId, "rappel-j1");
        }
        tousPartis = false;
        continue;
      }
      if (lienEmargement !== null) await marquerLienRemis(lienEmargement.tokenId, "rappel-j1");
    } catch (err) {
      // Fail-soft PAR STAGIAIRE, même raison.
      tousPartis = false;
      console.error(
        `[notifications] rappel-j1: erreur enrollment ${enrollment.id}:`,
        err instanceof Error ? err.message : String(err),
      );
    }
  }

  // Une session sans inscrit n'a personne à prévenir : ne rien attester. Elle
  // reste candidate, et le journal la nomme — c'est un écart à traiter (session
  // planifiée à la veille sans aucun stagiaire), pas un envoi réussi.
  if (session.enrollments.length === 0) {
    console.error(
      `[rappel-j1] session ${sessionId} SANS INSCRIT à la veille — aucun rappel à envoyer`,
    );
    return false;
  }

  return tousPartis;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerSatisfactionJ1
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie le questionnaire de satisfaction J+1 à un stagiaire.
 * Idempotent : jobId = qualiopi-satisfaction-j1-{enrollmentId}-{dateKey(dateFin)}.
 */
export async function envoyerSatisfactionJ1(enrollmentId: string): Promise<boolean> {
  if (isStub()) return false;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      trainee: { select: { id: true, email: true, nom: true, prenom: true } },
      session: {
        select: {
          numero: true,
          titreSession: true,
          dateFin: true,
        },
      },
    },
  });

  if (!enrollment) return false;

  // Garantit le questionnaire AVANT l'email (idempotent) : sans lui, le stagiaire
  // arriverait sur un portail vide. Échec → throw : le cron fail-soft par
  // enrollment loggera et re-tentera au scan suivant (pas d'email orphelin).
  await creerQuestionnaire({ enrollmentId, type: "satisfaction_chaud" });

  const { trainee, session } = enrollment;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  // Le stagiaire arrive authentifié dans mon-espace où le questionnaire est listé.
  const lienQuestionnaire = await getOrCreatePortailLien(trainee.id, baseUrl);
  const dk = dateKey(session.dateFin);

  const envoi = await enqueueEmail(
    "qualiopi-satisfaction-j1",
    trainee.email,
    "fr",
    {
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
      prenom: trainee.prenom,
      titreFormation: session.titreSession,
      dateFinFormation: fmtDate(session.dateFin),
      lienQuestionnaire,
      numeroSession: session.numero,
    },
    {
      jobId: `qualiopi-satisfaction-j1-${enrollmentId}-${dk}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "Enrollment",
      entityId: enrollmentId,
    },
  );
  if (!envoi.enqueued) {
    console.error(
      `[satisfaction-j1] NON ENVOYÉ — inscription ${enrollmentId} laissée candidate au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerSuiviJ30
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie le suivi post-formation J+30 à un stagiaire.
 * Idempotent : jobId = qualiopi-suivi-j30-{enrollmentId}-{dateKey(dateFin)}.
 */
export async function envoyerSuiviJ30(enrollmentId: string): Promise<boolean> {
  if (isStub()) return false;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      trainee: { select: { id: true, email: true, nom: true, prenom: true } },
      session: {
        select: {
          numero: true,
          titreSession: true,
          dateFin: true,
        },
      },
    },
  });

  if (!enrollment) return false;

  // Même garantie que J+1 : le questionnaire à froid doit exister avant l'email.
  await creerQuestionnaire({ enrollmentId, type: "satisfaction_froid" });

  const { trainee, session } = enrollment;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const dk = dateKey(session.dateFin);
  const lienPortail = await getOrCreatePortailLien(trainee.id, baseUrl);

  const envoi = await enqueueEmail(
    "qualiopi-suivi-j30",
    trainee.email,
    "fr",
    {
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
      prenom: trainee.prenom,
      titreFormation: session.titreSession,
      dateFinFormation: fmtDate(session.dateFin),
      lienPortail,
      // Le questionnaire à froid est créé plus haut ; le stagiaire l'y trouve,
      // comme le questionnaire à chaud de J+1 (même accès, pas d'accès de plus).
      lienQuestionnaire: lienPortail,
      numeroSession: session.numero,
    },
    {
      jobId: `qualiopi-suivi-j30-${enrollmentId}-${dk}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "Enrollment",
      entityId: enrollmentId,
    },
  );
  if (!envoi.enqueued) {
    console.error(
      `[suivi-j30] NON ENVOYÉ — inscription ${enrollmentId} laissée candidate au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerAttestationDisponible
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Notifie le stagiaire que son attestation/certificat est disponible.
 * Idempotent : jobId = qualiopi-attestation-disponible-{enrollmentId}.
 */
export async function envoyerAttestationDisponible(enrollmentId: string): Promise<boolean> {
  if (isStub()) return false;

  const enrollment = await prisma.enrollment.findUnique({
    where: { id: enrollmentId },
    select: {
      id: true,
      attestationResultat: true,
      statut: true,
      tauxPresencePct: true,
      presences: {
        select: {
          dureePrevueMinutes: true,
          dureeRealiseeMinutes: true,
          date: true,
          demiJournee: true,
        },
      },
      trainee: { select: { id: true, email: true, nom: true, prenom: true } },
      session: {
        select: {
          numero: true,
          titreSession: true,
        },
      },
    },
  });

  if (!enrollment) return false;

  const { trainee, session } = enrollment;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const lienPortail = await getOrCreatePortailLien(trainee.id, baseUrl);

  // Détermine le libellé du document selon le résultat d'attestation
  // Enum AttestationResultat : complete | partielle | aucune
  // 🔴 3e relecture A09 — la MÊME définition du « 0 h » que le service
  // (aucune minute réalisée sur les créneaux, sinon taux nul) : l'objet ne dit plus « partielle » d'une pièce
  // qui atteste qu'aucune heure n'a été suivie.
  const aucuneHeure = aucuneHeureSuivie({
    tauxPresencePct: enrollment.tauxPresencePct,
    creneaux: enrollment.presences,
  });
  const typeDocument: string =
    enrollment.attestationResultat === AttestationResultat.complete
      ? "attestation de formation"
      : enrollment.attestationResultat === AttestationResultat.partielle
        ? aucuneHeure
          ? "attestation de fin de formation (aucune heure suivie)"
          : "attestation de formation partielle"
        : "certificat de réalisation";

  // 🔴 Le moment de l'attestation est celui où le stagiaire est le PLUS enclin
  // à répondre : on glisse un rappel du questionnaire resté sans réponse DANS
  // cet email. ⚠️ L'attestation, elle, part QUOI QU'IL ARRIVE — c'est un droit
  // du stagiaire (L.6353-1) : la conditionner à la réponse serait une faute.
  const questionnairesEnAttente = await prisma.questionnaire.count({
    where: {
      enrollmentId,
      reponduAt: null,
      type: { in: ["satisfaction_chaud", "satisfaction_froid", "positionnement"] },
    },
  });

  // 🔴 2e relecture A09 (audit initial 2026-09-14) — exclu, abandon ou 0 h
  // suivie : la pièce est l'attestation des HEURES SUIVIES. L'e-mail ne dit ni
  // « atteste de votre participation » ni ne demande d'avis.
  const heuresSuiviesSeulement = !estInscriptionActive(enrollment.statut) || aucuneHeure;

  const envoi = await enqueueEmail(
    "qualiopi-attestation-disponible",
    trainee.email,
    "fr",
    {
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
      prenom: trainee.prenom,
      titreFormation: session.titreSession,
      typeDocument,
      lienPortail,
      numeroSession: session.numero,
      questionnaireEnAttente: questionnairesEnAttente > 0,
      ...(heuresSuiviesSeulement ? { heuresSuiviesSeulement: true } : {}),
    },
    {
      jobId: `qualiopi-attestation-disponible-${enrollmentId}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "Enrollment",
      entityId: enrollmentId,
    },
  );
  if (!envoi.enqueued) {
    console.error(
      `[attestation-disponible] NON ENVOYÉ — inscription ${enrollmentId} laissée candidate au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerRelanceQuestionnaire
// ─────────────────────────────────────────────────────────────────────────────

/** Libellés humains des questionnaires — pour le corps des relances. */
const LIBELLE_QUESTIONNAIRE: Record<string, string> = {
  positionnement: "questionnaire de positionnement",
  satisfaction_chaud: "questionnaire de satisfaction",
  satisfaction_froid: "questionnaire de suivi à 30 jours",
  satisfaction_entreprise: "enquête de satisfaction entreprise",
};

/**
 * Relance un questionnaire ENVOYÉ resté sans réponse.
 *
 * 🔴 Constaté sur le premier dossier réel : les questionnaires partaient, puis
 * plus rien. La relance est la moitié MANQUANTE du recueil — et sa trace
 * (`relanceCount`, `derniereRelanceAt`) est la preuve, devant l'auditeur, que
 * le processus existe. Une non-réponse d'un tiers n'est pas une faute de
 * l'organisme ; l'absence de tentative tracée, si.
 *
 * - Types stagiaire → email au stagiaire, lien portail.
 * - `satisfaction_entreprise` → email au CONTACT CLIENT, lien enquête publique.
 *
 * Ne décide PAS du calendrier : l'appelant (cron J+3/J+10, ou bouton console)
 * choisit quand. Incrémente la trace ici, dans le même geste que l'envoi.
 * Idempotence : le jobId inclut le numéro de relance — la relance N ne part
 * qu'une fois, la relance N+1 reste possible.
 */
/**
 * Envoie le questionnaire de POSITIONNEMENT au stagiaire (indicateur 8).
 *
 * 🔴 Remplace le repli sur `demanderAccesParEmail()`, qui envoyait le template
 * de RE-DEMANDE d'accès portail — un email affirmant une demande que le
 * stagiaire n'avait pas faite, et se terminant par « vous pouvez ignorer cet
 * email ». Constaté sur le premier dossier réel, la veille de la formation :
 * l'indicateur 8 reposait sur un message qui demandait qu'on l'ignore.
 *
 * ⚠️ Volontairement SANS garde sur `envoyeAt` : renvoyer le positionnement est
 * légitime (le stagiaire a perdu le mail, l'adresse a changé). La garde qui
 * compte — « déjà répondu » — est posée en amont dans `envoyerQuestionnaireAction`.
 */
export async function envoyerPositionnement(
  questionnaireId: string,
  rang?: number,
): Promise<boolean> {
  if (isStub()) return false;

  const q = await prisma.questionnaire.findUnique({
    where: { id: questionnaireId },
    select: {
      id: true,
      reponduAt: true,
      enrollment: {
        select: {
          trainee: { select: { id: true, email: true, nom: true, prenom: true } },
          session: { select: { numero: true, titreSession: true, dateDebut: true } },
        },
      },
    },
  });

  // Un positionnement déjà répondu n'a plus de destinataire : le renvoyer
  // laisserait croire au stagiaire que sa réponse s'est perdue.
  if (!q || q.reponduAt !== null) return false;

  const { trainee, session } = q.enrollment;
  if (!trainee.email) return false;

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const lienQuestionnaire = await getOrCreatePortailLien(trainee.id, baseUrl);

  const envoi = await enqueueEmail(
    "qualiopi-positionnement",
    trainee.email,
    "fr",
    {
      stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`.trim(),
      prenom: trainee.prenom,
      titreFormation: session.titreSession,
      dateDebutFormation: fmtDate(session.dateDebut),
      lienQuestionnaire,
      numeroSession: session.numero,
      // Clé facultative : absente au premier envoi, ≥ 2 pour une relance.
      ...(rang !== undefined && rang >= 2 ? { rang } : {}),
    },
    // 🔴 `jobId` horodaté, PAS `qualiopi-positionnement-${q.id}` : la
    // déduplication BullMQ rendrait tout renvoi silencieusement inopérant, et
    // c'est exactement le renvoi qu'on vient de rendre nécessaire.
    {
      jobId: `qualiopi-positionnement-${q.id}-${Date.now()}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "Questionnaire",
      entityId: q.id,
    },
  );
  if (!envoi.enqueued) {
    console.error(
      `[positionnement] NON ENVOYÉ — questionnaire ${questionnaireId} laissé candidat au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }
  return true;
}

export async function envoyerRelanceQuestionnaire(questionnaireId: string): Promise<boolean> {
  if (isStub()) return false;

  const q = await prisma.questionnaire.findUnique({
    where: { id: questionnaireId },
    select: {
      id: true,
      type: true,
      envoyeAt: true,
      reponduAt: true,
      relanceCount: true,
      enrollment: {
        select: {
          trainee: { select: { id: true, email: true, nom: true, prenom: true } },
          session: {
            select: {
              numero: true,
              titreSession: true,
              dateFin: true,
              client: { select: SELECT_CONTACT_CLIENT },
            },
          },
        },
      },
    },
  });

  // Jamais de relance sur un questionnaire non envoyé ou déjà répondu.
  if (!q || q.envoyeAt === null || q.reponduAt !== null) return false;

  const { trainee, session } = q.enrollment;
  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const numeroRelance = q.relanceCount + 1;
  const libelle = LIBELLE_QUESTIONNAIRE[q.type] ?? "questionnaire";

  if (q.type === "satisfaction_entreprise") {
    const client = session.client;
    // Sans email de contact, la relance n'a pas de destinataire — on sort SANS
    // toucher la trace : le compteur ne compte que de VRAIS envois.
    if (!client?.contactEmail) return false;
    // Cf. `envoyerEnqueteEntreprise` : la relance émet un lien NEUF. Elle le
    // doit — le clair du précédent n'est plus récupérable — et elle a raison de
    // le faire : une relance remplace l'invitation, elle ne la double pas.
    const token = await emettreLienQuestionnaire(q.id);
    const envoi = await enqueueEmail(
      "qualiopi-enquete-entreprise",
      client.contactEmail,
      "fr",
      {
        contactNom: client.contactNom ?? client.raisonSociale,
        ...identiteContact(client),
        raisonSociale: client.raisonSociale,
        titreFormation: session.titreSession,
        dateFinFormation: fmtDate(session.dateFin),
        lienEnquete: `${baseUrl}/fr/portail/enquete/${token}`,
        numeroSession: session.numero,
      },
      {
        jobId: `qualiopi-enquete-entreprise-relance-${q.id}-${numeroRelance}`,
        // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
        // atterrit dans `email_logs` sans dire QUI il concerne.
        entityType: "Questionnaire",
        entityId: q.id,
      },
    );
    if (!envoi.enqueued) {
      console.error(
        `[relance-questionnaire] NON ENVOYÉ — questionnaire ${questionnaireId} laissé candidat au rattrapage` +
          (envoi.garePourValidation === true
            ? " (e-mail garé en corbeille de validation)"
            : " (file de messages indisponible)") +
          // ⚠️ À dire explicitement : le jeton a DÉJÀ tourné quand on arrive ici.
          // Le lien précédemment envoyé au client ne fonctionne plus, et aucun
          // nouveau n'est parti. Le prochain passage du cron en émettra un.
          " — ATTENTION : le lien précédent a été invalidé par la rotation du jeton",
      );
      return false;
    }
  } else if (q.type === "positionnement") {
    // 🔴 2026-08-15 — MÊME DÉFAUT que l'envoi initial, trouvé en auditant les
    // autres e-mails à la demande de Will.
    //
    // Le cron `relance-questionnaires` ne filtre PAS sur le type : un
    // positionnement sans réponse à J+3 était relancé avec
    // `qualiopi-questionnaire-relance`, dont le corps affirme « Vous avez suivi
    // la formation X » et dont l'objet annonce « votre avis sur X ».
    //
    // Un positionnement se recueille AVANT la formation. Les deux phrases
    // étaient donc fausses, et la seconde transformait un questionnaire
    // préparatoire en enquête de satisfaction — sur une formation que le
    // stagiaire n'avait pas encore suivie.
    //
    // On relance avec le template de positionnement, qui dit « avant le début
    // de la formation » — la phrase juste dans les deux cas.
    //
    // 🔴 2026-08-24 — CETTE BRANCHE ÉTAIT LA SEULE DES TROIS À JETER SON RETOUR.
    // Ses deux sœurs, vingt lignes plus haut et vingt plus bas, testent
    // `envoi.enqueued` et rendent `false`. Ici l'appel était nu, et l'`update`
    // de `relanceCount` / `derniereRelanceAt` en fin de fonction était donc
    // atteint même quand rien n'était parti. Conséquence : deux relances
    // fantômes suffisaient à consommer `RELANCES_MAX = 2` et à fermer le
    // rattrapage définitivement, sur un stagiaire qui n'avait jamais rien reçu.
    //
    // 🔑 Trois branches, trois décisions indépendantes de lire ou non le
    // booléen : c'est la signature d'un prédicat recopié. Le cliquet
    // `__tests__/appelant-ne-jette-pas-le-booleen-denvoi.spec.ts` refuse
    // désormais la forme, pas le cas.
    if (!(await envoyerPositionnement(q.id, numeroRelance + 1))) {
      console.error(
        `[relance-questionnaire] NON ENVOYÉ — questionnaire ${questionnaireId} ` +
          "laissé candidat au rattrapage (positionnement : message garé en " +
          "corbeille de validation, ou file de messages indisponible)",
      );
      return false;
    }
  } else {
    const lienQuestionnaire = await getOrCreatePortailLien(trainee.id, baseUrl);
    const envoi = await enqueueEmail(
      "qualiopi-questionnaire-relance",
      trainee.email,
      "fr",
      {
        stagiairePrenomNom: `${trainee.prenom} ${trainee.nom}`,
        prenom: trainee.prenom,
        titreFormation: session.titreSession,
        libelleQuestionnaire: libelle,
        lienQuestionnaire,
        numeroSession: session.numero,
      },
      {
        jobId: `qualiopi-questionnaire-relance-${q.id}-${numeroRelance}`,
        // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
        // atterrit dans `email_logs` sans dire QUI il concerne.
        entityType: "Questionnaire",
        entityId: q.id,
      },
    );
    if (!envoi.enqueued) {
      console.error(
        `[relance-questionnaire] NON ENVOYÉ — questionnaire ${questionnaireId} laissé candidat au rattrapage` +
          (envoi.garePourValidation === true
            ? " (e-mail garé en corbeille de validation)"
            : " (file de messages indisponible)"),
      );
      return false;
    }
  }

  await prisma.questionnaire.update({
    where: { id: q.id },
    data: { relanceCount: numeroRelance, derniereRelanceAt: new Date() },
    // ADR 0060 — `select` explicite : sans lui, Prisma relit TOUTES les colonnes,
    // dont `origine_reponse`, que le worker (bâti ~50 min avant la migration de
    // l'app) ne trouverait pas encore en base.
    select: { id: true },
  });
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// envoyerEnqueteEntreprise
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie l'enquête ENTREPRISE au contact client d'une session réalisée.
 *
 * 🔴 L'indicateur 30 exige ≥ 2 sources distinctes. Le retour stagiaire est
 * automatisé ; celui de l'entreprise n'avait AUCUN canal — il se tapait à la
 * main dans la console. Le contact client reçoit une page publique à jeton ;
 * sa réponse est versée automatiquement en appréciation « entreprise ».
 *
 * Le questionnaire est ancré sur la PREMIÈRE inscription active de la session
 * (le schéma ancre tout questionnaire sur une inscription) — mais le
 * destinataire est le CONTACT CLIENT, jamais le stagiaire.
 *
 * Idempotent : `creerQuestionnaire` est un upsert, et le jobId est stable.
 * L'appelant marque `envoyeAt` après succès (même contrat que satisfaction-j1).
 */
export async function envoyerEnqueteEntreprise(sessionId: string): Promise<boolean> {
  if (isStub()) return false;

  const session = await prisma.trainingSession.findUnique({
    where: { id: sessionId },
    select: {
      id: true,
      numero: true,
      titreSession: true,
      dateFin: true,
      client: { select: SELECT_CONTACT_CLIENT },
      enrollments: {
        where: { statut: { in: ["planifiee", "presente"] } },
        orderBy: { createdAt: "asc" },
        take: 1,
        select: { id: true },
      },
    },
  });

  if (!session) return false;
  const enrollment = session.enrollments[0];
  const client = session.client;
  // Pas de contact email ou pas d'inscrit : rien à envoyer — throw pour que
  // l'appelant (cron fail-soft) le journalise au lieu de croire l'envoi fait.
  if (!enrollment || !client?.contactEmail) {
    throw new Error(
      `enquête entreprise: session ${sessionId} sans ${!enrollment ? "inscription active" : "email de contact client"}`,
    );
  }

  // 🔴 `D4-5-S1` — `creerQuestionnaire` ne retourne plus de jeton en clair : la
  // base n'en détient que l'empreinte. Créer reste idempotent ; ÉMETTRE un lien
  // est un acte distinct, qui fait tourner le jeton.
  //
  // ⚠️ Conséquence assumée : le lien envoyé précédemment à ce client meurt ici.
  // C'est inévitable (la colonne n'en porte qu'un, son clair n'est plus
  // récupérable) et c'est le meilleur des deux comportements — le dépôt l'a déjà
  // tranché pour le portail : avec le recyclage, un SEUL e-mail intercepté
  // valait un accès permanent.
  const { id: idQuestionnaire } = await creerQuestionnaire({
    enrollmentId: enrollment.id,
    type: "satisfaction_entreprise",
  });
  const token = await emettreLienQuestionnaire(idQuestionnaire);

  const baseUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://axion-ia.com";
  const dk = dateKey(session.dateFin);

  const envoi = await enqueueEmail(
    "qualiopi-enquete-entreprise",
    client.contactEmail,
    "fr",
    {
      contactNom: client.contactNom ?? client.raisonSociale,
      ...identiteContact(client),
      raisonSociale: client.raisonSociale,
      titreFormation: session.titreSession,
      dateFinFormation: fmtDate(session.dateFin),
      lienEnquete: `${baseUrl}/fr/portail/enquete/${token}`,
      numeroSession: session.numero,
    },
    {
      jobId: `qualiopi-enquete-entreprise-${sessionId}-${dk}`,
      // Rattachement du JOURNAL a son objet metier : sans lui, un rebond
      // atterrit dans `email_logs` sans dire QUI il concerne.
      entityType: "TrainingSession",
      entityId: sessionId,
    },
  );
  if (!envoi.enqueued) {
    console.error(
      `[enquete-entreprise] NON ENVOYÉ — session ${sessionId} laissée candidate au rattrapage` +
        (envoi.garePourValidation === true
          ? " (e-mail garé en corbeille de validation)"
          : " (file de messages indisponible)"),
    );
    return false;
  }
  return true;
}

// ─────────────────────────────────────────────────────────────────────────────
// notifierAlerteInterne
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Envoie une alerte interne à l'équipe Axion-IA (destinataire résolu par
 * `destinataireAlertesInternes()` : QUALIOPI_ALERTE_EMAIL, sinon
 * WEEKLY_REPORT_EMAIL, sinon l'adresse de l'organisme).
 * NE PAS utiliser pour notifier des stagiaires.
 * Idempotent : jobId = qualiopi-alerte-interne-{alerteId}.
 */
export async function notifierAlerteInterne(alerteId: string): Promise<void> {
  if (isStub()) return;

  // Claim atomique : pose notifiedAt AVANT l'enqueue. Un second appel (ou une
  // instance concurrente en HA) voit count=0 → skip (anti-spam, verrou persistant
  // qui survit à la purge Redis contrairement au jobId BullMQ).
  const claim = await prisma.alerteSysteme.updateMany({
    where: { id: alerteId, notifiedAt: null, resolue: false },
    data: { notifiedAt: new Date() },
  });
  if (claim.count === 0) return;

  const alerte = await prisma.alerteSysteme.findUnique({
    where: { id: alerteId },
    select: {
      id: true,
      code: true,
      niveau: true,
      titre: true,
      message: true,
      cibleType: true,
      cibleId: true,
      createdAt: true,
    },
  });

  if (!alerte) return;

  // Destinataire interne — SSOT `lib/destinataires-internes.ts`.
  //
  // 🔴 Le repli en dur était une adresse Gmail PERSONNELLE, et il était recopié
  // à la main dans un second fichier (celui des candidatures commerciales, qui
  // envoie le CV complet d'un candidat). Trois valeurs coexistaient pour la
  // même question : la troisième était juste, les deux autres fausses.
  // Décision de Will le 16/08 : `contact@axion-ia.com`, résolue en UN endroit.
  const destinataire = destinataireAlertesInternes();

  const payload: Record<string, unknown> = {
    niveau: alerte.niveau,
    code: alerte.code,
    titre: alerte.titre,
    message: alerte.message,
    createdAt: fmtDate(alerte.createdAt),
  };
  if (alerte.cibleType != null) payload["cibleType"] = alerte.cibleType;
  if (alerte.cibleId != null) payload["cibleId"] = alerte.cibleId;

  let enqueued = false;
  try {
    ({ enqueued } = await enqueueEmail("qualiopi-alerte-interne", destinataire, "fr", payload, {
      jobId: `qualiopi-alerte-interne-${alerteId}`,
      entityType: "AlerteSysteme",
      entityId: alerteId,
    }));
  } catch (err) {
    // Redis existe mais add() throw (coupure transitoire) : libère le verrou pour
    // re-tenter au prochain cron, puis propage (sinon "notifiée" sans email parti).
    await prisma.alerteSysteme.update({
      where: { id: alerteId },
      data: { notifiedAt: null },
    });
    throw err;
  }

  // Fail-soft : pas de connexion Redis → on libère le verrou pour re-tenter au
  // prochain cron (sinon "notifiée" sans email réellement parti).
  if (!enqueued) {
    await prisma.alerteSysteme.update({
      where: { id: alerteId },
      data: { notifiedAt: null },
    });
  }
}
