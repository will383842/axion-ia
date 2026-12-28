"use server";

// Rejouer un envoi en échec depuis le journal — lot 3 (2026-09-02).
//
// Le journal n'enregistre pas le contenu (ni sujet, ni variables) : il ne
// peut pas ré-émettre un e-mail lui-même. Mais BullMQ garde le job en échec
// (`removeOnFail: 5 000`), avec son gabarit et ses variables. On lui demande
// de le REPRENDRE : même destinataire, même contenu, journal repassé « en
// attente » pour que la clôture du worker le trouve.
//
// Avant : une ligne « Échec » était terminale à l'écran. Une clé SMTP périmée
// un vendredi soir laissait quarante lignes à ré-émettre à la main le lundi,
// déclencheur métier par déclencheur métier.

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import {
  logQualiopiActivity,
  requireAdminPublish,
  requireAdminWrite,
} from "@/server/actions/qualiopi/_guards";
import { leverBlocageAdresse } from "@/server/email/rebond-dur";
import { emailsQueue } from "@/server/queue/queues";
import { verdictAvantEnvoi, type MotifRetenue } from "@/server/email/suppression";
import { gabaritEnSommeil, MESSAGE_EMAIL_EN_SOMMEIL } from "@/server/qualiopi/financements/sommeil";
import {
  PLAFOND_RENVOI_LOT,
  FENETRE_RENVOI_JOURS,
  DELAI_REPRISE_MS,
  horsSommeil,
  horsLienRefuse,
  estLienRefuse,
  peutEtreReprise,
} from "./query";
import { destinatairesFermes, reconnaitreProtegees } from "./destinataires-proteges";
import { codeDuMotif } from "./motif-trace";
import { estMotifIssueDouteuse, horsIssueDouteuse } from "@/server/email/motif-issue-inconnue";

/** Dire POURQUOI un message n'est pas reparti, en français, à l'écran. */
const LIBELLE_RETENUE: Readonly<Record<MotifRetenue, string>> = {
  rebond_dur: "en rebond définitif (adresse à corriger)",
  desabonne: "désabonné",
  // 2026-09-19 — l'opposition ne retient QUE les sollicitations (marketing,
  // relances et invitation du réseau d'apporteurs) : « tout envoi » était faux,
  // une facture ou une convocation part toujours.
  oppose: "opposé aux sollicitations",
  // Décision du 11/11/2026 : une demande d'effacement écarte la personne de TOUT envoi.
  ecarte_effacement: "écarté de tout envoi (demande d'effacement)",
};

const MESSAGE_LIEN_REFUSE =
  "Cet e-mail ne se renvoie pas d'ici : son lien de signature serait mort. Renvoyez le document depuis sa fiche.";

const MESSAGE_ISSUE_INCONNUE =
  "Issue inconnue : ce message est peut-être déjà arrivé, il n'est pas renvoyé. Vérifiez auprès du destinataire.";

const MESSAGE_PROTEGE = "Cet e-mail ne se renvoie pas avec votre rôle.";

const schema = z.object({ id: z.string().uuid() });

export type ResultatRenvoi = { ok: true; jobId: string } | { ok: false; error: string };

export async function renvoyerEmailAction(input: { id: string }): Promise<ResultatRenvoi> {
  const session = await requireAdminWrite();
  const parsed = schema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Identifiant invalide." };

  const ligne = await prisma.emailLog.findUnique({
    where: { id: parsed.data.id },
    select: {
      id: true,
      status: true,
      jobId: true,
      template: true,
      dueAt: true,
      createdAt: true,
      error: true,
      attempts: true,
      recipient: true,
      entityType: true,
      entityId: true,
    },
  });
  if (!ligne) return { ok: false, error: "Ligne introuvable." };
  // Avant tout autre refus : aucun message ne doit dire quoi que ce soit de cette ligne.
  if (destinatairesFermes(session.role) && (await reconnaitreProtegees([ligne]))(ligne)) {
    return { ok: false, error: MESSAGE_PROTEGE };
  }
  // Une ligne restée « en attente » (coupure entre la réservation et la reprise du job) se
  // reprend aussi, passé le délai ; l'état réel du job est vérifié plus bas.
  const reprise = ligne.status === "pending";
  if (ligne.status !== "failed" && !reprise) {
    return { ok: false, error: "Seul un envoi en échec se rejoue." };
  }
  const echeance = ligne.dueAt ?? ligne.createdAt;
  if (reprise && !(Date.now() - echeance.getTime() > DELAI_REPRISE_MS)) {
    return {
      ok: false,
      error: "Cet envoi est en attente depuis moins de 15 minutes : rien n'a été renvoyé.",
    };
  }
  // Un gabarit en sommeil ne repart pas : ni écriture, ni appel à la file.
  if (gabaritEnSommeil(ligne.template)) return { ok: false, error: MESSAGE_EMAIL_EN_SOMMEIL };
  if (estLienRefuse(ligne.error)) return { ok: false, error: MESSAGE_LIEN_REFUSE };
  // Le relais a pu accepter le message : jamais de renvoi, à l'unité comme en lot.
  if (estMotifIssueDouteuse(ligne.error)) return { ok: false, error: MESSAGE_ISSUE_INCONNUE };
  if (!ligne.jobId) {
    return {
      ok: false,
      error: "Cet envoi n'a pas d'identifiant de job : le ré-émettre depuis son écran d'origine.",
    };
  }
  if (!emailsQueue) {
    return { ok: false, error: "La file d'envoi est injoignable (Redis)." };
  }

  const job = await emailsQueue.getJob(ligne.jobId);
  if (!job) {
    return {
      ok: false,
      error:
        "Le job a été purgé de la file (rétention BullMQ dépassée) : le ré-émettre depuis son écran d'origine.",
    };
  }
  const etat = await job.getState();
  if (etat !== "failed") {
    return { ok: false, error: `Le job est « ${etat} », pas en échec : rien à rejouer.` };
  }
  // 🔴 JAMAIS DE DOUBLE ENVOI. Une ligne « en attente » n'est reprise que si son job n'a PAS
  // tourné depuis la réservation : il s'est terminé AVANT l'échéance posée alors. Sinon il a
  // tenté l'envoi et a laissé la ligne ouverte : issue inconnue, l'e-mail a pu partir.
  if (reprise && !(ligne.dueAt && job.finishedOn && job.finishedOn < ligne.dueAt.getTime())) {
    return {
      ok: false,
      error:
        "Issue inconnue : cet e-mail est peut-être déjà parti, rien n'a été renvoyé. Vérifiez chez le relais avant tout nouvel envoi.",
    };
  }

  // L'action refuse ce que l'écran ne propose pas.
  if (reprise && !peutEtreReprise(ligne)) {
    return { ok: false, error: "Cet envoi ne peut pas être repris : rien n'a été renvoyé." };
  }

  // La réservation efface le motif : sa trace (codes seuls) est écrite AVANT, au mieux (un échec
  // d'écriture du journal est avalé par `logQualiopiActivity` et n'arrête pas le renvoi).
  if (ligne.error) {
    await logQualiopiActivity({
      session,
      action: "emails.renvoi_motif_precedent",
      targetType: "qualiopi.email_log",
      targetId: ligne.id,
      changes: { motif: codeDuMotif(ligne.error) },
    });
  }

  // La ligne est REVENDIQUÉE avant de reprendre le job : un double clic ne
  // trouve plus de ligne « en échec », et le worker ne peut pas clore la ligne
  // avant que « en attente » soit écrit (il l'écraserait, à vie).
  // `dueAt` remis à maintenant : la sonde ne la compte pas comme bloquée, et c'est le repère
  // d'une éventuelle reprise. Pour une reprise, l'ancienne échéance sert de verrou.
  // W1-S6 — l'ancien motif est effacé : sinon la sonde lirait l'incident précédent sur une
  // ligne « en attente ». Une reprise impossible le restaure (plus bas), depuis la lecture.
  const revendication = await prisma.emailLog.updateMany({
    where: reprise
      ? { id: ligne.id, status: "pending", dueAt: ligne.dueAt }
      : { id: ligne.id, status: "failed" },
    data: { status: "pending", failedAt: null, error: null, dueAt: new Date() },
  });
  if (revendication.count === 0) {
    return { ok: false, error: "Un renvoi est déjà en cours pour cet envoi." };
  }
  try {
    await job.retry();
  } catch {
    await prisma.emailLog.updateMany({
      where: { id: ligne.id, status: "pending" },
      data: { status: "failed", failedAt: new Date(), error: ligne.error },
    });
    return { ok: false, error: "Le renvoi n'a pas pu être lancé : réessayez." };
  }
  // Jamais l'adresse du destinataire dans un journal de conteneur.
  console.warn(`[admin-emails] renvoi demandé : ${ligne.template} (job ${ligne.jobId})`);
  revalidatePath("/fr/[adminPrefix]/emails-envoyes", "page");
  return { ok: true, jobId: ligne.jobId };
}

/**
 * Variante pour un `<form action>` de composant serveur.
 *
 * 🔴 2026-09-17 — ELLE AVALAIT LE MOTIF DU REFUS. La version précédente
 * écrivait `console.warn` et rendait `void` : l'écran se rechargeait à
 * l'identique, la ligne restait « Échec », et l'admin ne pouvait pas distinguer
 * « j'ai cliqué et ça a marché » de « le job a été purgé de la file ». Un geste
 * dont le résultat n'est visible que dans un journal de conteneur n'est pas un
 * geste : c'est un bouton décoratif.
 *
 * Le résultat repart désormais dans l'URL, et l'écran l'affiche en clair.
 */
export async function renvoyerEmailActionFormulaire(
  adminPrefix: string,
  id: string,
): Promise<void> {
  const r = await renvoyerEmailAction({ id });
  const base = `/fr/${encodeURIComponent(adminPrefix)}/emails-envoyes`;
  redirect(
    r.ok
      ? `${base}?renvoi=ok&n=1`
      : `${base}?renvoi=erreur&motif=${encodeURIComponent(r.error.slice(0, 200))}`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Renvoi EN LOT — remettre à la poste ce qui est resté à quai
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Clé du verrou consultatif Postgres (paire arbitraire stable, propre au renvoi
 * d'e-mails — distincte de celle du seed du référentiel).
 */
const VERROU_RENVOI: readonly [number, number] = [4242, 7];

export type ResultatRenvoiLot =
  | {
      ok: true;
      renvoyes: number;
      destinataires: number;
      irrecuperables: number;
      /** Retenus par la liste de suppression : désabonné, opposé, rebond dur. */
      retenus: number;
    }
  | { ok: false; error: string };

const schemaLot = z.object({
  /**
   * 🔴 CONFIRMATION EXPLICITE, et elle n'est pas décorative : ce bouton écrit à
   * des personnes réelles. L'action REFUSE tant que ce champ ne vaut pas
   * exactement « oui » — un `<form>` posté à la main, un double-clic sur un
   * lien, un rejeu de requête ne peuvent pas la fabriquer par accident.
   */
  confirmation: z.literal("oui"),
  /**
   * Le nombre que l'utilisateur AVAIT SOUS LES YEUX en cliquant.
   *
   * 🔑 On n'en renvoie jamais plus. Si trois échecs de plus sont tombés entre
   * l'affichage et le clic, ils attendront le prochain geste : envoyer plus que
   * ce qui a été montré, c'est agir au-delà du consentement obtenu.
   */
  attendus: z.number().int().min(1).max(PLAFOND_RENVOI_LOT),
  /**
   * 🔴 BORNE HAUTE — ajoutée en relecture le 2026-09-17.
   *
   * `attendus` bornait le NOMBRE, pas l'IDENTITÉ. Le tri étant `failedAt desc`,
   * trois échecs tombés entre l'affichage et le clic passaient devant, et
   * partaient À LA PLACE de ceux qu'on avait sous les yeux. Le consentement
   * porte sur des messages précis, pas sur un cardinal.
   *
   * Obligatoire : sans borne, on retomberait sur « tout ce qui existe », et un
   * repli silencieux est exactement ce qu'on cherche à éviter ici.
   */
  jusquA: z.coerce.date(),
});

/**
 * Renvoie en une fois les e-mails restés en échec.
 *
 * ## Anti-doublon — pourquoi un verrou ET une revendication
 *
 * Deux administrateurs qui cliquent à la même seconde, ou un double-clic sur un
 * réseau lent, rejoueraient chacun les mêmes jobs : la même convocation
 * partirait deux fois à la même personne. Deux garanties, superposées :
 *
 *  1. `pg_try_advisory_xact_lock` — un seul renvoi en lot à la fois, sur toute
 *     l'application. Le second n'attend pas, il est refusé avec un motif lisible
 *     (attendre rendrait le double-clic silencieusement destructeur au lieu de
 *     bruyamment refusé) ;
 *  2. la REVENDICATION — dans la même transaction, les lignes retenues passent
 *     de `failed` à `pending`. Un second passage ne les voit donc plus comme des
 *     échecs, même après libération du verrou. C'est cette écriture-là qui tient
 *     l'idempotence dans la durée ; le verrou ne tient que l'instant.
 *
 * Les jobs BullMQ sont repris APRÈS le commit : un `retry()` n'est pas
 * annulable par un rollback, donc il ne doit jamais avoir lieu avant que la
 * revendication soit acquise. Une ligne dont le job ne peut pas être repris est
 * remise en `failed` avec le motif — jamais laissée en `pending`, ce qui la
 * ferait passer pour un envoi en cours qui n'arrivera jamais.
 */
export async function renvoyerEchecsEnLotAction(input: {
  confirmation: string;
  attendus: number;
  /** Horodatage ISO de l'AFFICHAGE : on ne renvoie rien d'arrivé après. */
  jusquA?: string | undefined;
}): Promise<ResultatRenvoiLot> {
  const session = await requireAdminWrite();

  const parsed = schemaLot.safeParse(input);
  if (!parsed.success) {
    // Un seul message pour les deux refus possibles (case non cochée, borne
    // d'affichage absente ou illisible), et il dit les deux gestes : un message
    // qui ne nommerait que la case laisserait sans issue quiconque poste un
    // formulaire périmé.
    return {
      ok: false,
      error: "Renvoi non confirmé : rechargez l'écran, puis cochez la case avant de renvoyer.",
    };
  }
  if (!emailsQueue) {
    return { ok: false, error: "La file d'envoi est injoignable (Redis) : rien n'a été renvoyé." };
  }

  const depuis = new Date(Date.now() - FENETRE_RENVOI_JOURS * 24 * 3600_000);

  const ferme = destinatairesFermes(session.role);

  const revendiquees = await prisma.$transaction(async (tx) => {
    // ⚠️ Postgres n'expose `pg_try_advisory_xact_lock` qu'en `(bigint)` ou
    // `(int4, int4)` ; Prisma binde les nombres JS en bigint, d'où le cast.
    const [verrou] = await tx.$queryRaw<{ locked: boolean }[]>`
      SELECT pg_try_advisory_xact_lock(${VERROU_RENVOI[0]}::int4, ${VERROU_RENVOI[1]}::int4) AS locked
    `;
    if (!verrou?.locked) return null;

    const lues = await tx.emailLog.findMany({
      where: {
        status: "failed",
        jobId: { not: null },
        failedAt: { gte: depuis, lte: parsed.data.jusquA },
        // Un gabarit en sommeil ne repart pas, et n'est pas compté.
        ...horsSommeil(),
        // Ni un lien de signature refusé, ni une issue inconnue.
        ...horsLienRefuse(),
        AND: [horsIssueDouteuse()],
      },
      orderBy: { failedAt: "desc" },
      // Rôle fermé : candidats et apporteurs sont écartés en mémoire, puis on coupe.
      take: ferme ? PLAFOND_RENVOI_LOT * 10 : parsed.data.attendus,
      // ⚠️ `error` et `failedAt` sont RELUS pour être CONSERVÉS : ce sont les
      // seules pièces de diagnostic de l'incident, et la version précédente les
      // écrasait au retour d'échec.
      select: {
        id: true,
        jobId: true,
        template: true,
        recipient: true,
        marketing: true,
        error: true,
        failedAt: true,
        entityType: true,
        entityId: true,
      },
    });
    let candidates = lues;
    if (ferme) {
      const protegee = await reconnaitreProtegees(lues);
      candidates = lues.filter((l) => !protegee(l)).slice(0, parsed.data.attendus);
    }
    // La réservation efface les motifs : une seule entrée en garde la trace (codes seuls), écrite
    // hors transaction AVANT le commit, pour survivre à un arrêt du conteneur. Au mieux : si cette
    // écriture échoue, `logQualiopiActivity` avale l'erreur et le renvoi continue.
    const motifs = candidates.flatMap((c) =>
      c.error ? [{ ligne: c.id, motif: codeDuMotif(c.error) }] : [],
    );
    if (motifs.length > 0) {
      await logQualiopiActivity({
        session,
        action: "emails.renvoi_motif_precedent",
        targetType: "qualiopi.email_log",
        changes: { motifs },
      });
    }
    // Réservation ligne par ligne : seules les lignes encore « en échec » sont obtenues (un
    // « Renvoyer » à l'unité a pu en prendre une depuis la lecture).
    const obtenues: typeof candidates = [];
    for (const candidate of candidates) {
      const { count } = await tx.emailLog.updateMany({
        where: { id: candidate.id, status: "failed" },
        data: {
          status: "pending",
          // 🔑 `dueAt` remis à MAINTENANT — défaut trouvé en relecture. Sans cela,
          // dix-huit lignes vieilles de deux jours repassent « en attente » avec
          // une échéance largement dépassée, et la sonde lève aussitôt
          // `emails_bloques_en_file` : « la file n'est pas consommée, AUCUN e-mail
          // ne part ». Le geste de réparation aurait fabriqué sa propre fausse
          // alerte critique, sur l'écran qu'on venait de nettoyer.
          dueAt: new Date(),
          // W1-S6 — l'ancien motif est effacé : sur une ligne « en attente », la sonde le lirait
          // comme l'état présent. Une reprise impossible le restaure (plus bas), depuis la lecture.
          error: null,
        },
      });
      if (count === 1) obtenues.push(candidate);
    }
    return obtenues;
  });

  if (revendiquees === null) {
    return { ok: false, error: "Un renvoi est déjà en cours : patientez quelques secondes." };
  }
  if (revendiquees.length === 0) {
    return { ok: false, error: "Plus aucun envoi en échec à renvoyer." };
  }

  let renvoyes = 0;
  let retenus = 0;
  const irrecuperables: Array<{ id: string; motif: string }> = [];
  for (const ligne of revendiquees) {
    try {
      // 🔴 LA LISTE DE SUPPRESSION — défaut trouvé en relecture le 2026-09-17.
      //
      // `verdictAvantEnvoi` ne s'applique qu'à l'ENFILAGE (`enqueueEmail`). Un
      // `job.retry()` reprend le job d'origine, et le worker ne consulte aucune
      // liste : une adresse désabonnée, opposée ou en rebond dur ENTRE l'échec
      // et le renvoi était servie quand même — jusqu'à deux cents d'un coup.
      // C'est un manquement à l'opposition (RGPD) autant qu'un dégât de
      // réputation d'envoi (rebond dur rejoué en masse).
      const verdict = await verdictAvantEnvoi(ligne.recipient, {
        template: ligne.template,
        marketing: ligne.marketing,
      });
      if (verdict.retenu) {
        retenus += 1;
        irrecuperables.push({
          id: ligne.id,
          motif: `Retenu : destinataire ${LIBELLE_RETENUE[verdict.motif]}.`,
        });
        continue;
      }

      const job = await emailsQueue.getJob(ligne.jobId as string);
      if (!job) {
        irrecuperables.push({ id: ligne.id, motif: "Job purgé de la file (rétention dépassée)." });
        continue;
      }
      const etat = await job.getState();
      if (etat !== "failed") {
        irrecuperables.push({ id: ligne.id, motif: `Job « ${etat} » côté file, pas en échec.` });
        continue;
      }
      await job.retry();
      renvoyes += 1;
    } catch (e) {
      irrecuperables.push({
        id: ligne.id,
        motif: `Reprise impossible : ${e instanceof Error ? e.message : String(e)}`,
      });
    }
  }

  // Les lignes qu'on n'a pas su reprendre RETOURNENT en échec. Les laisser en
  // « en attente » les ferait passer pour des envois en cours, et elles
  // disparaîtraient du seul écran qui les montre.
  //
  // ⚠️ `failedAt` reprend sa valeur D'ORIGINE et `error` CONSERVE le motif
  // initial, le nouveau étant seulement ajouté derrière. La version précédente
  // écrasait les deux : l'alerte publiait ensuite « il y a 0 min » et une cause
  // fabriquée par le renvoi lui-même (« Job purgé de la file »), en effaçant le
  // `535 Authentication Failed` — seule pièce permettant de comprendre
  // l'incident. Une réparation qui détruit le diagnostic n'en est pas une.
  const parId = new Map(revendiquees.map((l) => [l.id, l]));
  for (const ko of irrecuperables) {
    const origine = parId.get(ko.id);
    const motifCumule = origine?.error
      ? `${origine.error} | renvoi : ${ko.motif}`
      : `renvoi : ${ko.motif}`;
    // Seulement si la ligne est toujours « en attente » : une ligne passée entre-temps en
    // « envoyé » ne redevient jamais un échec (elle serait renvoyée une seconde fois).
    await prisma.emailLog
      .updateMany({
        where: { id: ko.id, status: "pending" },
        data: {
          status: "failed",
          failedAt: origine?.failedAt ?? new Date(),
          error: motifCumule.slice(0, 500),
        },
      })
      .catch(() => undefined);
  }

  const destinataires = new Set(revendiquees.map((l) => l.recipient.trim().toLowerCase())).size;

  await logQualiopiActivity({
    session,
    action: "emails.renvoi_en_lot",
    targetType: "qualiopi.email_log",
    changes: {
      demandes: revendiquees.length,
      renvoyes,
      retenus,
      irrecuperables: irrecuperables.length,
      destinatairesDistincts: destinataires,
      // Pas d'adresses : le registre d'activité n'est pas un carnet d'adresses.
      gabarits: [...new Set(revendiquees.map((l) => l.template))],
    },
  });

  revalidatePath("/fr/[adminPrefix]/emails-envoyes", "page");
  return { ok: true, renvoyes, destinataires, irrecuperables: irrecuperables.length, retenus };
}

/** Variante `<form action>` : le résultat repart dans l'URL, pas dans un log. */
export async function renvoyerEchecsEnLotFormulaire(
  adminPrefix: string,
  formData: FormData,
): Promise<void> {
  const r = await renvoyerEchecsEnLotAction({
    confirmation: String(formData.get("confirmation") ?? ""),
    attendus: Number(formData.get("attendus") ?? 0),
    jusquA: String(formData.get("jusqua") ?? ""),
  });
  const base = `/fr/${encodeURIComponent(adminPrefix)}/emails-envoyes`;
  redirect(
    r.ok
      ? `${base}?renvoi=lot&n=${r.renvoyes}&d=${r.destinataires}&ko=${r.irrecuperables}&ret=${r.retenus}`
      : `${base}?renvoi=erreur&motif=${encodeURIComponent(r.error.slice(0, 200))}`,
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Lever le blocage d'une adresse en rebond dur
// ─────────────────────────────────────────────────────────────────────────────

const schemaLevee = z.object({ adresse: z.string().trim().email().max(320) });

export type ResultatLevee = { ok: true; levees: number } | { ok: false; error: string };

/**
 * « Lever le blocage » : l'adresse est correcte malgré le rebond (rejet de politique, boîte pleine
 * classée 5xx…). Ses lignes « bounced / hard » passent à « hard_leve », avec qui et quand.
 * Réservée aux rôles d'administration (`admin`, `super_admin`) ; aucune donnée supprimée.
 */
export async function leverBlocageAdresseAction(input: {
  adresse: string;
}): Promise<ResultatLevee> {
  const session = await requireAdminPublish();
  const parsed = schemaLevee.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Adresse invalide." };
  const levees = await leverBlocageAdresse({
    adresse: parsed.data.adresse,
    parUserId: session.userId,
  });
  await logQualiopiActivity({
    action: "email.blocage_adresse.leve",
    targetType: "EmailLog",
    targetId: null,
    changes: { lignes: levees },
    session,
  });
  revalidatePath("/", "layout");
  return { ok: true, levees };
}

/** Formulaire de la pastille : lève, puis revient à la page d'origine. */
export async function leverBlocageAdresseFormulaire(formData: FormData): Promise<void> {
  const adresse = String(formData.get("adresse") ?? "");
  const retour = String(formData.get("retour") ?? "");
  const r = await leverBlocageAdresseAction({ adresse });
  // Retour borné à un chemin relatif du site (jamais une URL externe).
  const base = /^\/[A-Za-z0-9/_\-[\]()]*$/.test(retour) && !retour.startsWith("//") ? retour : "/";
  redirect(`${base}?blocage=${r.ok ? "leve" : "erreur"}`);
}
