/**
 * Les messages qui suivent un geste d'appel (régime `appel_v4`) : e-mails à l'apporteur, message au client, information
 * interne sur Telegram.
 *
 * Règles :
 *  · tout part APRÈS la transaction du geste (jamais dedans) ; seule la RÉSERVATION du message au client (`c2DemandeAt`)
 *    s'écrit dans la transaction de l'essai, pour que « une seule fois » tienne en base ;
 *  · une erreur d'envoi ne change jamais le résultat du geste : aucune fonction d'ici ne lève ;
 *  · interrupteur `equipe.appel_reception` éteint (ou illisible) : aucun envoi, aucune réservation ;
 *  · l'information interne est SANS SON, une fois au plus (clé `appel-info-<fait>-<demandeId>[-n]`), sans note libre ni
 *    nom de la personne jointe : le prénom de l'apporteur et le nom de l'entreprise seulement ;
 *  · les e-mails à l'apporteur ont leur `jobId` stable (`emetteurs-appel.ts`) : un geste rejoué n'en envoie pas deux.
 *
 * Sans `server-only` : le module est aussi atteint par l'échéance, qui tourne dans le worker.
 */
import { alerterUrgent } from "@/features/apporteurs-reseau/alerte-telegram";
import { finReservation, jourParis } from "@/features/apporteurs-reseau/regle-attribution";
import { lireReservations } from "@/features/apporteurs-reseau/reservation-presentation";
import { adminPath } from "@/lib/admin-path";
import { decryptPii } from "@/lib/pii-crypto";
import { prisma } from "@/lib/prisma";
import { SITE_URL } from "@/lib/site-url";
import { CLES_EQUIPE, interrupteurEquipeActif } from "@/server/equipe/interrupteurs";

import {
  emettreCoordonnees,
  emettreDelaiFini,
  emettreRappeler,
  emettreReservee,
  libelleHeure,
  mettreEnFileMessageClient,
  REGIME_APPEL,
} from "./emetteurs-appel";

const JOUR_MS = 86_400_000;

/** Client de la transaction (ou le client global) pour lire l'interrupteur et poser la réservation. */
type Db = Pick<typeof prisma, "teamMemberDemande">;

/** Vrai seulement si l'interrupteur est allumé : clé absente, mal formée ou illisible = éteint. Ne lève jamais. */
export async function messagesAppelAllumes(db: unknown = prisma): Promise<boolean> {
  try {
    return await interrupteurEquipeActif(CLES_EQUIPE.appelReception, db as never);
  } catch {
    return false;
  }
}

// ───────────────────────── textes (purs, exportés pour les tests) ─────────────────────────

const lienConsole = (demandeId: string): string =>
  `${SITE_URL.replace(/\/+$/, "")}${adminPath("fr", `collaborateurs/demandes/${demandeId}`)}`;

/** « 18 h » le jour même, « demain 18 h » le lendemain, sinon « jeudi 24 décembre, 18 h » (heure de Paris). */
export function libelleLimiteInterne(limite: Date, maintenant: Date): string {
  const jour = jourParis(limite);
  if (jour === jourParis(maintenant)) return libelleHeure(limite);
  if (jour === jourParis(new Date(maintenant.getTime() + JOUR_MS))) {
    return `demain ${libelleHeure(limite)}`;
  }
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(limite);
  return `${p}, ${libelleHeure(limite)}`;
}

/** « 17/12 » (jour de Paris). */
function jourCourt(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

const MOYENS_CONTACT: Readonly<Record<string, string>> = {
  telephone: "par téléphone",
  visio: "en visio",
  presence: "sur place",
  ecrit: "par écrit",
};
const SUITES_CONTACT: Readonly<Record<string, string>> = {
  rdv: "rendez-vous prévu",
  rappel: "rappel prévu",
  documentation: "documentation à envoyer",
  ne_plus_contacter: "ne plus contacter",
  rien: "pas de suite",
};

/** Une seule ligne, sans retour à la ligne ni espace en trop : ce que saisit un humain ne casse jamais le message. */
const ligne = (v: string): string => v.replace(/\s+/g, " ").trim();

export function texteInfoPrise(e: {
  prenom: string;
  entreprise: string;
  limite: Date;
  maintenant: Date;
  lien: string;
}): string {
  return `✋ ${e.prenom} prend la demande de ${e.entreprise}. Appel possible jusqu'à ${libelleLimiteInterne(e.limite, e.maintenant)}. Rien à faire. ${e.lien}`;
}

export function texteInfoEssai(e: {
  prenom: string;
  entreprise: string;
  numero: number;
  limite: Date;
  maintenant: Date;
  lien: string;
}): string {
  return `📞 ${e.prenom} a essayé d'appeler ${e.entreprise} sans réponse (essai ${e.numero} sur 2). Demande gardée jusqu'à ${libelleLimiteInterne(e.limite, e.maintenant)}. Rien à faire. ${e.lien}`;
}

export function texteInfoContact(e: {
  prenom: string;
  entreprise: string;
  faitAt: Date;
  moyen: string;
  suite: string;
  lien: string;
  aControler?: boolean;
}): string {
  const moyen = MOYENS_CONTACT[e.moyen] ?? "";
  const suite = SUITES_CONTACT[e.suite] ?? "";
  return `✅ ${e.prenom} a parlé à ${e.entreprise} (le ${jourCourt(e.faitAt)} à ${libelleHeure(e.faitAt)}${moyen ? `, ${moyen}` : ""}).${suite ? ` Suite : ${suite}.` : ""} ${e.aControler ? "À contrôler." : "Rien à faire."} ${e.lien}`;
}

// ───────────────────────── lectures (hors transaction) ─────────────────────────

async function noms(
  apporteurId: string | null,
  submissionId: string,
): Promise<{ prenom: string; entreprise: string }> {
  let prenom = "";
  if (apporteurId) {
    const a = await prisma.apporteurReseau.findUnique({
      where: { id: apporteurId },
      select: { prenom: true },
    });
    prenom = a ? ligne(decryptPii(a.prenom) ?? "") : "";
  }
  const s = await prisma.submission.findUnique({
    where: { id: submissionId },
    select: { companyName: true },
  });
  return {
    prenom: prenom || "Un apporteur",
    entreprise: ligne(s?.companyName ?? "") || "une entreprise",
  };
}

/** Une information interne, sans son, une fois au plus. Ne lève jamais. */
async function informer(cle: string, etape: string, texte: () => Promise<string>): Promise<void> {
  try {
    await alerterUrgent({
      cle,
      texte,
      etape,
      groupe: "clients",
      silencieux: true,
      refuserSansGarde: true,
    });
  } catch {
    // Ne change jamais le résultat du geste.
  }
}

async function sansErreur(f: () => Promise<unknown>): Promise<void> {
  try {
    await f();
  } catch {
    // Ne change jamais le résultat du geste.
  }
}

// ───────────────────────── réservation du message au client (DANS la transaction) ─────────────────────────

/**
 * Pose `c2DemandeAt = maintenant` par une écriture conditionnelle (`where c2DemandeAt null`). À appeler DANS la
 * transaction du geste, une fois l'écriture du geste réussie : rendue avec elle, annulée avec elle. Vrai seulement si cet
 * appel a posé la réservation (donc seul à devoir envoyer). Interrupteur éteint : rien n'est écrit, faux.
 */
export async function reserverMessageClient(
  tx: Db,
  demandeId: string,
  maintenant: Date,
): Promise<boolean> {
  if (!(await messagesAppelAllumes(tx))) return false;
  const r = await tx.teamMemberDemande.updateMany({
    where: { id: demandeId, regime: REGIME_APPEL, c2DemandeAt: null, c2EnvoyeAt: null },
    data: { c2DemandeAt: maintenant },
  });
  return r.count === 1;
}

/** Après la transaction : met le message au client en file (la réservation est posée), puis `c2EnvoyeAt`. */
export async function envoyerMessageClientReserve(
  demandeId: string,
  reserveAt: Date,
): Promise<void> {
  await sansErreur(() => mettreEnFileMessageClient(demandeId, reserveAt));
}

// ───────────────────────── après chaque geste (APRÈS la transaction) ─────────────────────────

export interface ApresPrise {
  demandeId: string;
  apporteurId: string;
  submissionId: string;
  /** Heure limite de l'option, posée par la prise. */
  limite: Date;
  maintenant: Date;
}

/** Prise réussie : e-mail des coordonnées à l'apporteur, puis information interne. */
export async function apresPrise(e: ApresPrise): Promise<void> {
  if (!(await messagesAppelAllumes())) return;
  await sansErreur(() => emettreCoordonnees(e.demandeId));
  await informer(`appel-info-prise-${e.demandeId}`, "appel-info-prise", async () =>
    texteInfoPrise({
      ...(await noms(e.apporteurId, e.submissionId)),
      limite: e.limite,
      maintenant: e.maintenant,
      lien: lienConsole(e.demandeId),
    }),
  );
}

export interface ApresEssai {
  demandeId: string;
  apporteurId: string;
  submissionId: string;
  /** Numéro de l'essai qui vient d'être compté : 1 ou 2. */
  numero: number;
  /** Nouvelle heure limite. */
  limite: Date;
  maintenant: Date;
  /** `c2DemandeAt` posé par CE geste, dans sa transaction ; `null` si le message au client est déjà réservé. */
  messageReserveAt: Date | null;
}

/** Essai noté : rappel à l'apporteur, message au client (une seule fois), information interne. */
export async function apresEssai(e: ApresEssai): Promise<void> {
  const allume = await messagesAppelAllumes();
  // Une réservation posée dans la transaction est menée à son terme, même si l'interrupteur vient de s'éteindre :
  // la décision a été prise dans la transaction, et rien d'autre ne la reprendrait.
  if (allume) await sansErreur(() => emettreRappeler(e.demandeId, e.numero));
  if (e.messageReserveAt) await envoyerMessageClientReserve(e.demandeId, e.messageReserveAt);
  if (!allume) return;
  await informer(`appel-info-essai-${e.demandeId}-${e.numero}`, "appel-info-essai", async () =>
    texteInfoEssai({
      ...(await noms(e.apporteurId, e.submissionId)),
      numero: e.numero,
      limite: e.limite,
      maintenant: e.maintenant,
      lien: lienConsole(e.demandeId),
    }),
  );
}

export interface ApresContact {
  demandeId: string;
  apporteurId: string;
  submissionId: string;
  faitAt: Date;
  moyen: string;
  suite: string;
  /** Présentation réservée ou liée par ce geste (`affectation = 'gardee'`), sinon `null`. */
  presentationId: string | null;
  /** Apporteur plus habilité : contact enregistré, mais à contrôler par l'équipe. */
  aControler?: boolean;
}

/** Fin de réservation d'une présentation : la ligne de réservation, sinon 60 jours après sa réception. */
async function finDeReservation(presentationId: string): Promise<Date | null> {
  const reservation = (await lireReservations([presentationId])).get(presentationId);
  if (reservation) return reservation.reserveeJusquAt;
  const p = await prisma.presentationEntreprise.findUnique({
    where: { id: presentationId },
    select: { recueAt: true },
  });
  return p ? finReservation(p.recueAt) : null;
}

/**
 * Réservation posée APRÈS le contact, par l'ajout du SIRET ou par la clôture d'un examen « maintenir » : le seul message
 * est l'e-mail « réservée » (fin de réservation, date du contact), même interrupteur que les autres, une seule fois par
 * demande (même `jobId`). À appeler après la transaction.
 */
export async function apresReservationTardive(e: {
  demandeId: string;
  presentationId: string;
  contactAt: Date;
}): Promise<void> {
  if (!(await messagesAppelAllumes())) return;
  await sansErreur(async () => {
    const fin = await finDeReservation(e.presentationId);
    if (fin) await emettreReservee(e.demandeId, fin, e.contactAt);
  });
}

/** Contact noté : e-mail « réservée » si le client est réservé, puis information interne. */
export async function apresContact(e: ApresContact): Promise<void> {
  if (!(await messagesAppelAllumes())) return;
  if (e.presentationId) {
    const presentationId = e.presentationId;
    await sansErreur(async () => {
      const fin = await finDeReservation(presentationId);
      if (fin) await emettreReservee(e.demandeId, fin, e.faitAt);
    });
  }
  await informer(`appel-info-contact-${e.demandeId}`, "appel-info-contact", async () =>
    texteInfoContact({
      ...(await noms(e.apporteurId, e.submissionId)),
      faitAt: e.faitAt,
      moyen: e.moyen,
      suite: e.suite,
      lien: lienConsole(e.demandeId),
      aControler: e.aControler === true,
    }),
  );
}

/**
 * Échéance : la demande vient d'être reprise par Axion-IA.com. `emettreDelaiFini` exige `repriseAt` posé ET
 * `appelEtat = 'echue'`, relus en base : aucun e-mail pour une ligne qui n'est pas dans cet état.
 */
export async function apresReprise(demandeId: string): Promise<void> {
  if (!(await messagesAppelAllumes())) return;
  await sansErreur(() => emettreDelaiFini(demandeId));
}
