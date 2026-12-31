/**
 * Le MOTEUR UNIQUE des missions de formateur indépendant (lot L11c, 08 §2.5,
 * 08b §3.1) : `reevaluerMission` lit les faits, calcule l'étape
 * (`etapeMission`) et fait la SEULE chose due à cette étape.
 *
 *   - lettre due : lettre v2 émise (`genererLettreMissionV2`) AUX CONDITIONS
 *     FIGÉES AU CHOIX (tarif, forfait, régime de TVA de la mission — jamais
 *     recalculés ici), liée à CETTE mission, empreinte rangée, F26 ;
 *   - bloquée : motif mémorisé, F32 si le motif CHANGE (et seulement pour une
 *     pièce que le formateur peut fournir), alerte ;
 *   - acceptée, client pas encore engagé : F25, à la réponse seulement.
 *
 * 🔑 Interrupteurs : `formateurs.lettre_auto` ET `formateurs.lettre_v2`.
 * L'un ou l'autre absent : rien n'est lu, rien n'est écrit — exactement le
 * comportement d'avant (la lettre se génère à la main depuis la console).
 *
 * 🔑 IDEMPOTENT, SOUS VERROU (T2). Un verrou consultatif de transaction par
 * mission sérialise les réveils simultanés (convention signée et « J'accepte »
 * à la même minute, crochet et passage horaire) ; le second relit la lettre
 * posée par le premier et ne fait rien. Les e-mails portent un `jobId`
 * déterministe.
 *
 * Ne lève jamais. Aucun nom ni montant dans les journaux ni dans Telegram.
 * Module NEUTRE (Prisma seulement) : le worker le charge.
 */

import { sendTelegram } from "@/lib/telegram";
import { prisma } from "@/lib/prisma";
import { STATUTS_ACCORD_DONNE } from "@/server/qualiopi/trainers/mission-formateur";
import { journaliser } from "@/server/journal/journaliser";
import {
  MOTIF_CHANGEMENT_FORMATEUR,
  genererLettreMissionV2,
} from "@/server/qualiopi/documents/lettre-mission-v2-generation";
import { verrouillerPiece } from "@/server/qualiopi/documents/signature/garde-signature-piece";
import { PIECES_ENGAGEANTES } from "@/server/qualiopi/documents/signature/pieces-engageantes";
import { FORMATEUR_BASE_PATH } from "@/server/formateur/routes";
import type { Prisma } from "../../../../prisma/generated/client";

import { eurosCourts, forfaitSelonLieu } from "./choix-formateur";
import { journeesDuFormateur } from "./argent/journees-du-formateur";
import { empreinteDeMetadata } from "./empreinte-mission";
import { EMPREINTE_SELECT, empreinteDeLaMission } from "./empreinte-mission-lecture";
import { envoyer } from "./envois";
import { etapeMission, type EtapeMission } from "./etape-mission";
import { MANQUES_MISSION, MANQUES_VIGILANCE } from "./garde-mission";
import { MANQUES_SUIVI_QUALITE_SET } from "./suivi-qualite/regles";
import { envoyerUneSeuleFois, type EnvoiUneFois } from "./paiement/envoi-unique";
import { instantAnnulation } from "./paiement/instant-annulation";
import { indemnitePeutEtreDue } from "./paiement/indemnite-peut-etre-due";
import { emailDeFermeture } from "./paiement/email-fermeture";
import { MOTIF_INDEMNITE_A_LA_MAIN } from "./paiement/garde-promesse-indemnite";
import { controlerGardeMission } from "./garde-mission-portes";
import { interrupteurAllume } from "./interrupteur-allume";
import { envoiAllume } from "./interrupteurs-envoi";

const isStub = (): boolean => process.env.DATABASE_URL?.includes("stub.invalid") ?? false;

export type CauseReevaluation =
  "reponse" | "convention" | "signature_lettre" | "accord_hors_outil" | "passage";

export type ActionMoteur =
  | "coupe"
  | "rien"
  | "lettre_emise"
  | "lettre_refusee"
  | "lettre_rectifiee"
  | "lettre_annulee"
  /** Lot C (M11) : mission acceptée SANS lettre, fermée (e-mail ou alerte, une seule fois). */
  | "mission_fermee"
  | "bloquee_notifiee"
  | "accord_enregistre"
  | "erreur";

export interface ResultatReevaluation {
  readonly etape: EtapeMission | null;
  readonly action: ActionMoteur;
}

/** Les deux interrupteurs du moteur. Lus à l'appel ; absents = arrêté. */
export async function moteurAllume(): Promise<boolean> {
  return (await envoiAllume("lettre_auto")) && (await interrupteurAllume("lettre_v2"));
}

const DATE_LONGUE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Europe/Paris",
});

function dateCivile(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function civileLongue(iso: string): string {
  return DATE_LONGUE.format(new Date(`${iso}T12:00:00.000Z`));
}

async function alerter(body: string): Promise<void> {
  try {
    await sendTelegram({ tag: "AUTO", body });
  } catch {
    // Une alerte manquée ne défait jamais l'acte.
  }
}

function lienFiche(sessionId: string): string {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const prefixe = process.env.ADMIN_URL_PREFIX ?? "admin";
  const chemin = `/fr/${prefixe}/qualiopi/sessions/${sessionId}#formateur`;
  return site ? `${site}${chemin}` : `(console ${chemin})`;
}

function lienEspaceFormateur(suite = ""): string | null {
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  return site ? `${site}${FORMATEUR_BASE_PATH}${suite}` : null;
}

/**
 * Ce que le formateur peut fournir, dit dans F32. Un manque qui n'est pas de
 * son fait (registre, fiche inactive, erreur) ne lui est jamais écrit.
 */
const MANQUE_POUR_LE_FORMATEUR: ReadonlyMap<string, string> = new Map([
  // L'attestation URSSAF n'y figure plus (décision du 14/10/2026) : elle ne bloque jamais
  // la lettre d'une mission acceptée (`MANQUES_VIGILANCE`), seul le paiement l'attend.
  [MANQUES_MISSION.nda, "votre numéro de déclaration d'activité"],
  [MANQUES_MISSION.ndaEnCours, "votre numéro de déclaration d'activité"],
  [MANQUES_MISSION.contrat, "la signature de votre contrat-cadre"],
]);

const MISSION_SELECT = {
  id: true,
  statut: true,
  role: true,
  trainerId: true,
  sessionId: true,
  lettreMissionId: true,
  lettreBlocageMotif: true,
  reponduAt: true,
  accordHorsOutilAt: true,
  tarifHtCents: true,
  forfaitDeplacementParJourHtCents: true,
  regimeTvaFige: true,
  trainer: {
    select: {
      statut: true,
      organismeSousTraitantId: true,
      regimeTvaHonoraires: true,
      prenom: true,
      nom: true,
      email: true,
    },
  },
  session: {
    select: {
      numero: true,
      titreSession: true,
      statut: true,
      dateDebut: true,
      dateFin: true,
      formateurPrincipalId: true,
      lieuType: true,
      modalite: true,
      lieuAdresse: true,
      lieuCodePostal: true,
      lieuVille: true,
      jours: { select: { date: true, heureDebut: true, heureFin: true, trainerId: true } },
      sessionFormateurs: { select: { trainerId: true } },
      // Une demi-journée signée n'est jamais « annulée » (indemnité).
      emargementContresignatures: {
        where: { revokedAt: null },
        select: { trainerId: true, date: true, demiJournee: true },
      },
    },
  },
  lettreMission: {
    select: {
      annuleeAt: true,
      annuleePar: true,
      metadata: true,
      signatures: { where: { revokedAt: null }, select: { partie: true } },
    },
  },
} as const;

/**
 * Réévalue UNE mission. Ne lève jamais. Interrupteurs coupés : `coupe`, sans
 * rien lire d'autre.
 */
export async function reevaluerMission(
  missionId: string,
  cause: CauseReevaluation,
  maintenant: Date,
): Promise<ResultatReevaluation> {
  if (isStub()) return { etape: null, action: "coupe" };
  if (!(await moteurAllume())) return { etape: null, action: "coupe" };
  try {
    return await prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${`mission-formateur:${missionId}`}))`;
        return agir(missionId, cause, maintenant);
      },
      { maxWait: 15_000, timeout: 300_000 },
    );
  } catch (err) {
    console.error(
      `[moteur-mission] réévaluation impossible (mission ${missionId}) :`,
      err instanceof Error ? err.message : String(err),
    );
    return { etape: null, action: "erreur" };
  }
}

/** Les faits lus et l'étape calculée d'UNE mission (sans rien écrire). */
export interface EtatMission {
  readonly mission: MissionLue;
  readonly etape: EtapeMission;
  readonly gardeRefus: ReadonlyArray<string>;
  readonly empreinteActuelle: string;
  /** Tarif de la journée figé sur la mission (au choix), à défaut 350 € HT. */
  readonly tarifEffectif: number;
}

// Calcul partagé (C4) : reste exporté d'ici pour les appelants existants.
export { EMPREINTE_SELECT, empreinteDeLaMission };

/**
 * Lit les faits d'une mission d'indépendant et calcule son étape. `null` si
 * la mission n'est pas celle d'un indépendant en nom propre au rang principal
 * (un organisme suit son propre circuit, lot L11f ; un salarié n'a pas de
 * lettre). Lecture seule : la page « Missions » et le moteur lisent ceci.
 */
export async function lireEtatMission(
  missionId: string,
  maintenant: Date,
): Promise<EtatMission | null> {
  const m = await prisma.missionFormateur.findUnique({
    where: { id: missionId },
    select: MISSION_SELECT,
  });
  if (m === null) return null;
  if (
    m.role !== "principal" ||
    m.trainer.statut !== "sous_traitant" ||
    m.trainer.organismeSousTraitantId !== null
  ) {
    return null;
  }
  const s = m.session;
  const [clientEngage, financeurEnAttente, garde, v1Signee] = await Promise.all([
    prisma.documentGenere.count({
      where: {
        sessionId: m.sessionId,
        type: { in: [...PIECES_ENGAGEANTES] },
        statutSignature: "signee",
        annuleeAt: null,
      },
    }),
    prisma.documentGenere.count({
      where: {
        sessionId: m.sessionId,
        conditionSuspensiveOpco: true,
        etatConditionSuspensive: "en_attente",
        annuleeAt: null,
      },
    }),
    // Sans mission en jeu : la mission est déjà acceptée, son montant ne décide de rien.
    // Mais l'habilitation (ind. 21) se juge sur SA formation : une décision « non
    // habilité » versée après l'acceptation arrête la lettre.
    controlerGardeMission(m.trainerId, maintenant, undefined, { sessionId: m.sessionId }),
    // Une lettre émise avant le moteur (non liée), déjà signée par le formateur :
    // c'est SA lettre ; le moteur n'en émet pas d'autre.
    m.lettreMission === null || m.lettreMission.annuleeAt !== null
      ? prisma.documentGenere.findFirst({
          where: {
            type: "lettre_mission",
            sessionId: m.sessionId,
            trainerId: m.trainerId,
            annuleeAt: null,
            signatures: { some: { revokedAt: null, partie: "formateur" } },
          },
          select: { signatures: { where: { revokedAt: null }, select: { partie: true } } },
        })
      : Promise.resolve(null),
  ]);
  // Décision du 14/10/2026 (contrat-cadre v4, art. 18.2) : une mission ACCEPTÉE est
  // maintenue sans attestation URSSAF ; seul le virement l'attend (`virement-mission.ts`).
  // Les autres manques bloquent toujours la lettre.
  // Qualiopi ind. 21 — de même, le suivi qualité refuse une NOUVELLE mission, jamais la
  // lettre d'une mission déjà acceptée.
  const gardeRefus = garde.refus.filter(
    (r) => !MANQUES_VIGILANCE.has(r) && !MANQUES_SUIVI_QUALITE_SET.has(r),
  );
  const { tarifEffectif, empreinte: empreinteActuelle } = empreinteDeLaMission(m);
  const lettre =
    m.lettreMission !== null && m.lettreMission.annuleeAt === null
      ? {
          signeeFormateur: m.lettreMission.signatures.some((x) => x.partie === "formateur"),
          signeeAxion: m.lettreMission.signatures.some((x) => x.partie !== "formateur"),
          empreinte: empreinteDeMetadata(m.lettreMission.metadata),
        }
      : v1Signee !== null
        ? {
            signeeFormateur: true,
            signeeAxion: v1Signee.signatures.some((x) => x.partie !== "formateur"),
            // Émise hors du moteur : aucune empreinte, jamais « périmée » par lui.
            empreinte: null,
          }
        : null;
  const etape = etapeMission(
    {
      statut: m.statut,
      sessionStatut: s.statut,
      dateDebut: s.dateDebut,
      dateFin: s.dateFin,
      affecte: s.formateurPrincipalId === m.trainerId,
      clientEngage: clientEngage > 0,
      financeurEnAttente: financeurEnAttente > 0,
      gardeRefus,
      lettre,
      empreinteActuelle,
    },
    maintenant,
  );
  return { mission: m, etape, gardeRefus, empreinteActuelle, tarifEffectif };
}

async function agir(
  missionId: string,
  cause: CauseReevaluation,
  maintenant: Date,
): Promise<ResultatReevaluation> {
  const etat = await lireEtatMission(missionId, maintenant);
  if (etat === null) return { etape: null, action: "rien" };
  const { mission: m, etape, empreinteActuelle } = etat;
  const s = m.session;
  const garde = { refus: etat.gardeRefus };

  switch (etape) {
    case "lettre_due":
      return emettreLettre(m, empreinteActuelle, etat.tarifEffectif, maintenant);
    case "bloquee":
      return notifierBlocage(m, garde.refus, maintenant);
    case "client_pas_engage":
      if (cause === "reponse" || cause === "accord_hors_outil") {
        await envoyer({
          gabarit: "formateur-accord-enregistre",
          destinataire: m.trainer.email,
          entityType: "Trainer",
          entityId: m.trainerId,
          jobId: `formateur-accord-enregistre-${m.id}`,
          payload: { prenom: m.trainer.prenom, valeurs: { intitulé: s.titreSession } },
        });
        return { etape, action: "accord_enregistre" };
      }
      return { etape, action: "rien" };
    case "lettre_perimee":
      return rectifierLettre(m, etat, maintenant);
    case "close":
      return fermerMission(m, maintenant);
    default:
      return { etape, action: "rien" };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Fin de mission (L11e, 08b §3.4) : formateur remplacé ou retiré, session
// annulée ou reportée, alors qu'une lettre vit encore
// ─────────────────────────────────────────────────────────────────────────────

/** Pourquoi la mission se ferme ; chaque cause a son motif système fermé. */
export type CauseFermeture = "changement_formateur" | "session_annulee" | "session_reportee";

/** Motifs système d'annulation de la lettre NON signée (08 §2.6, liste fermée). */
export const MOTIF_FERMETURE: Readonly<Record<CauseFermeture, string>> = {
  // Le MÊME libellé que le générateur (une seule écriture par cause).
  changement_formateur: MOTIF_CHANGEMENT_FORMATEUR,
  session_annulee: "Session annulée (session_annulee)",
  session_reportee: "Session reportée (session_reportee)",
};

/** Statuts d'une mission qui peut porter une lettre à fermer : accord donné, ou
 * accord donné puis RETIRÉ par l'équipe (`retirerMissionsOuvertes`). */
const STATUTS_FERMABLES = [...STATUTS_ACCORD_DONNE, "retiree"] as const;

/** Marqueur : lettre signée gardée, Will prévenu une fois (rien d'autre n'est fait). */
export const MOTIF_FERMEE_LETTRE_SIGNEE =
  "Mission fermée alors que la lettre est signée : Will décide (annuler avec motif, ou constater).";

/** Marqueur (lot C, M11) : mission fermée sans lettre, formateur prévenu une fois. */
export const MOTIF_FERMEE_SANS_LETTRE =
  "Mission fermée alors qu'aucune lettre n'avait été adressée : formateur prévenu.";

/** Marqueur (lot L8-5) : indemnité peut-être due, un humain décide. */
export const MOTIF_INDEMNITE_A_DECIDER =
  "Mission fermée à moins de 72 heures : indemnité d'annulation à décider.";

/** Marqueur (lot L8-5) : un administrateur a décidé qu'aucune indemnité n'est due. */
export const MOTIF_AUCUNE_INDEMNITE =
  "Mission fermée : aucune indemnité due, décidé par un administrateur.";

/** Marqueur (lot L8-5) : la lettre avait été annulée à la main, rien n'est dû. */
export const MOTIF_FERMEE_LETTRE_DEJA_ANNULEE =
  "Mission fermée après annulation de la lettre : aucune indemnité à décider.";

export { MOTIF_INDEMNITE_A_LA_MAIN };

/** Une mission déjà traitée ne se referme pas une seconde fois. */
const DEJA_DECIDE: ReadonlyArray<string> = [
  MOTIF_INDEMNITE_A_DECIDER,
  MOTIF_AUCUNE_INDEMNITE,
  MOTIF_INDEMNITE_A_LA_MAIN,
  MOTIF_FERMEE_LETTRE_DEJA_ANNULEE,
];

/**
 * Au-delà de ce délai après le retrait, une mission dont l'accord a été noté HORS
 * OUTIL ne déclenche plus aucun e-mail : pas d'annonce tardive d'un vieux retrait.
 */
const DELAI_MAX_EMAIL_RETRAIT_HORS_OUTIL_MS = 48 * 3_600_000;

/** L'instant réel de l'annulation ou du retrait (`null` : introuvable). */
function instantDuRetrait(m: MissionLue): Promise<Date | null> {
  return instantAnnulation({
    sessionId: m.sessionId,
    trainerId: m.trainerId,
    sessionStatut: m.session.statut,
    retire: m.statut === "retiree" || m.session.formateurPrincipalId !== m.trainerId,
    accepteeAt: m.reponduAt ?? m.accordHorsOutilAt ?? null,
  });
}

/** L'indemnité peut-elle être due à ce formateur ? (instant réel, sinon maintenant) */
async function peutEtreDue(m: MissionLue, commencee: boolean, maintenant: Date): Promise<boolean> {
  const instant = await instantDuRetrait(m);
  return indemnitePeutEtreDue(m, { instant, commencee, maintenant });
}

async function alerterADecider(m: MissionLue, fait: string): Promise<void> {
  await alerter(
    `💶 Session ${m.session.numero} : ${fait}, indemnité d'annulation à décider (page Missions). ${lienFiche(m.sessionId)}`,
  );
}

/** L8-5 — ne jamais dire « retenu » d'un e-mail que la corbeille n'a pas reçu. */
function sortDeLEmail(issue: EnvoiUneFois): string {
  if (issue === "en-validation") return "e-mail retenu";
  if (issue === "deja_parti") return "e-mail déjà retenu";
  if (issue === "sans_objet") return "aucun e-mail, une décision a été prise entre-temps";
  return "e-mail NON retenu : prévenez le formateur à la main";
}

/**
 * L8-5 — l'e-mail de fermeture. Indemnité peut-être due : garé hors règles, sous le
 * verrou du formateur, et seulement si la mission attend toujours la décision.
 */
async function envoyerFermeture(
  m: MissionLue,
  e: Parameters<typeof envoyer>[0] & { jobId: string },
  due: boolean,
): Promise<EnvoiUneFois> {
  if (!due) return envoyer(e);
  try {
    return await envoyerUneSeuleFois(
      m.trainerId,
      { ...e, exigerValidation: true },
      { missionId: m.id, motifs: [MOTIF_INDEMNITE_A_DECIDER, MOTIF_INDEMNITE_A_LA_MAIN] },
    );
  } catch (err) {
    console.error(
      `[moteur-mission] e-mail d'indemnité non garé (mission ${m.id}) :`,
      err instanceof Error ? err.message : String(err),
    );
    return "indisponible";
  }
}

/**
 * L8-5 — lettre annulée À LA MAIN avant la fermeture : l'indemnité se juge quand même.
 * Aucun e-mail automatique (l'administrateur a agi à la main : jamais un doublon).
 */
async function fermerLettreDejaAnnulee(
  m: MissionLue,
  cause: CauseFermeture,
  maintenant: Date,
): Promise<ResultatReevaluation> {
  const rien = { etape: "close", action: "rien" } as const;
  if (m.lettreBlocageMotif === MOTIF_FERMEE_LETTRE_SIGNEE) return rien;
  const commencee =
    m.session.dateDebut.getTime() <= maintenant.getTime() ||
    m.session.jours.some((j) => dateCivile(j.date) <= dateCivile(maintenant));
  const due = await peutEtreDue(m, commencee, maintenant);
  const marque = await prisma.missionFormateur.updateMany({
    where: {
      id: m.id,
      OR: [{ lettreBlocageMotif: null }, { lettreBlocageMotif: { notIn: [...DEJA_DECIDE] } }],
    },
    data: {
      lettreBlocageMotif: due ? MOTIF_INDEMNITE_A_DECIDER : MOTIF_FERMEE_LETTRE_DEJA_ANNULEE,
      lettreBlocageNotifieAt: maintenant,
    },
  });
  if (marque.count !== 1 || !due) return rien;
  await journaliser(prisma, {
    action: "qualiopi.mission.fermee_lettre_deja_annulee",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: { cause, documentId: m.lettreMissionId },
    session: null,
  });
  await alerterADecider(
    m,
    "mission fermée à moins de 72 heures, lettre déjà annulée à la main, aucun e-mail au formateur",
  );
  return { etape: "close", action: "mission_fermee" };
}

/** La cause de fermeture d'une mission acceptée, ou `null` si elle ne se ferme pas. */
export function causeFermeture(f: {
  readonly sessionStatut: string;
  readonly affecte: boolean;
}): CauseFermeture | null {
  if (f.sessionStatut === "annulee") return "session_annulee";
  if (f.sessionStatut === "reportee") return "session_reportee";
  if (!f.affecte) return "changement_formateur";
  return null;
}

/**
 * Une mission dont l'accord était donné ne tient plus. Sa lettre vivante :
 *   - NON signée par le formateur : annulée par le système avec son motif fermé
 *     (jamais supprimée ni réécrite), F30 ou F31 dans leur variante « lettre non
 *     signée » (aucune indemnité annoncée), Will prévenu ;
 *   - signée : GARDÉE au registre ; Will est prévenu une fois et décide (D40).
 *     Aucune indemnité n'est calculée ici (lot L12f).
 * Sans lettre vivante : rien (le retrait de l'affectation suit son cours habituel).
 */
async function fermerMission(m: MissionLue, maintenant: Date): Promise<ResultatReevaluation> {
  if (!(STATUTS_FERMABLES as ReadonlyArray<string>).includes(m.statut)) {
    return { etape: "close", action: "rien" };
  }
  const lettre = m.lettreMission;
  if (m.lettreMissionId === null) return fermerSansLettre(m, maintenant);
  if (lettre === null) return { etape: "close", action: "rien" };
  if (DEJA_DECIDE.includes(m.lettreBlocageMotif ?? "")) return { etape: "close", action: "rien" };
  // Retirée mais encore affectée (réaffectation de la même personne) : rien.
  if (m.statut === "retiree" && m.session.formateurPrincipalId === m.trainerId) {
    return { etape: "close", action: "rien" };
  }
  // L'état de la SESSION prime : une mission retirée sur une session ensuite
  // annulée (ou reportée) se ferme pour cette raison-là (F31), pas pour un
  // changement de formateur.
  // Mais un formateur RETIRÉ n'est pas reconduit par un report : pour lui, la
  // cause reste le changement de formateur (F30), jamais le report.
  const cause =
    m.statut === "retiree" && m.session.statut !== "annulee"
      ? "changement_formateur"
      : causeFermeture({
          sessionStatut: m.session.statut,
          affecte: m.statut !== "retiree" && m.session.formateurPrincipalId === m.trainerId,
        });
  if (cause === null) return { etape: "close", action: "rien" };
  if (lettre.annuleeAt !== null) {
    // Annulée par le moteur : déjà traitée. Annulée À LA MAIN : l'indemnité se juge quand même.
    return lettre.annuleePar && lettre.annuleePar !== "system"
      ? fermerLettreDejaAnnulee(m, cause, maintenant)
      : { etape: "close", action: "rien" };
  }

  const signee = lettre.signatures.some((x) => x.partie === "formateur");
  // Une journée a déjà commencé : la lettre est la pièce des journées animées.
  // Jamais annulée par le système ; Will décide, comme pour une lettre signée.
  const commencee =
    m.session.dateDebut.getTime() <= maintenant.getTime() ||
    m.session.jours.some((j) => dateCivile(j.date) <= dateCivile(maintenant));
  if (signee || commencee) {
    if (m.lettreBlocageMotif === MOTIF_FERMEE_LETTRE_SIGNEE) {
      return { etape: "close", action: "rien" };
    }
    // Écriture CONDITIONNELLE : un passage concurrent (`fermerLesEcartes` ne
    // prend pas le verrou de l'écarté) a pu poser le marqueur ; un seul prévient.
    const marque = await prisma.missionFormateur.updateMany({
      where: {
        id: m.id,
        OR: [
          { lettreBlocageMotif: null },
          { lettreBlocageMotif: { not: MOTIF_FERMEE_LETTRE_SIGNEE } },
        ],
      },
      data: { lettreBlocageMotif: MOTIF_FERMEE_LETTRE_SIGNEE, lettreBlocageNotifieAt: maintenant },
    });
    if (marque.count !== 1) return { etape: "close", action: "rien" };
    await journaliser(prisma, {
      action: "qualiopi.mission.fermee_lettre_signee",
      targetType: "MissionFormateur",
      targetId: m.id,
      changes: { cause, documentId: m.lettreMissionId, signee, commencee },
      session: null,
    });
    await alerter(
      `📌 Session ${m.session.numero} : mission fermée, lettre ${
        signee ? "déjà signée par le formateur" : "d'une session commencée"
      } gardée au registre : à vous de décider. ${lienFiche(m.sessionId)}`,
    );
    return { etape: "close", action: "rien" };
  }

  // L8-5 — jugé AVANT toute écriture : une lecture en échec ne ferme rien.
  const due = await peutEtreDue(m, false, maintenant);
  // Écriture CONDITIONNELLE : seulement si la lettre vit encore et n'a reçu
  // aucune signature du formateur entre-temps.
  // L'annulation et le marqueur « à décider » dans la MÊME transaction : l'un sans
  // l'autre, la lettre serait morte et l'indemnité oubliée.
  const lettreId = m.lettreMissionId;
  const annulee = await prisma.$transaction(async (tx) => {
    // Verrou d'abord : une signature en cours est attendue, puis vue par l'écriture qui suit.
    await verrouillerPiece(tx, lettreId);
    const r = await tx.documentGenere.updateMany({
      where: {
        id: lettreId,
        annuleeAt: null,
        signatures: { none: { revokedAt: null, partie: "formateur" } },
      },
      data: { annuleeAt: maintenant, annuleeMotif: MOTIF_FERMETURE[cause], annuleePar: "system" },
    });
    if (r.count !== 1) return false;
    if (due) {
      await tx.missionFormateur.updateMany({
        where: { id: m.id },
        data: { lettreBlocageMotif: MOTIF_INDEMNITE_A_DECIDER, lettreBlocageNotifieAt: maintenant },
      });
    }
    return true;
  });
  if (!annulee) return { etape: "close", action: "rien" };
  await journaliser(prisma, {
    action: "qualiopi.mission.lettre_annulee",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: { cause, documentId: m.lettreMissionId },
    session: null,
  });
  // REPORT (08b §3.4) : l'ancienne lettre est annulée ; la nouvelle viendra avec
  // l'accord sur les nouvelles dates. Le formateur est en général reconduit :
  // F30 (« la mission ne vous est plus confiée ») serait faux. Aucun e-mail.
  if (cause === "session_reportee") {
    if (due) {
      await alerterADecider(m, "session reportée à moins de 72 heures, lettre annulée");
      return { etape: "close", action: "lettre_annulee" };
    }
    await alerter(
      `🗂️ Session ${m.session.numero} : session reportée, lettre non signée annulée par le système. La nouvelle lettre suivra l'accord sur les nouvelles dates. ${lienFiche(m.sessionId)}`,
    );
    return { etape: "close", action: "lettre_annulee" };
  }
  // Étape 4 : lettre non signée, indemnité annoncée. Étape 2 : aucune indemnité.
  const { gabarit, payload } = emailDeFermeture(m, cause, due ? 4 : 2);
  const issue = await envoyerFermeture(
    m,
    {
      gabarit,
      destinataire: m.trainer.email,
      entityType: "Trainer",
      entityId: m.trainerId,
      jobId: `${gabarit}-${m.id}`,
      payload,
    },
    due,
  );
  if (issue !== "deja_parti" && issue !== "sans_objet") await signalerEnvoi(m, gabarit, issue);
  if (due) {
    await alerterADecider(m, `mission fermée à moins de 72 heures, ${sortDeLEmail(issue)}`);
  } else {
    await alerter(
      `🗂️ Session ${m.session.numero} : mission fermée, lettre non signée annulée par le système. ${lienFiche(m.sessionId)}`,
    );
  }
  return { etape: "close", action: "lettre_annulee" };
}

/**
 * Lot C (M11, hors argent) — une mission dont l'accord était donné, qui n'a JAMAIS reçu de
 * lettre, puis retirée ou dont la session est annulée. Le formateur l'apprend : F30 ou F31,
 * variante « sans lettre » (aucune lettre à annuler, aucune indemnité annoncée). Une seule
 * fois, par un marqueur posé AVANT l'envoi (écriture conditionnelle).
 *   - session reportée : le formateur est en général reconduit, aucun e-mail ;
 *   - mission retirée avant toute réponse : rien (il n'avait rien accepté) ;
 *   - session déjà commencée : pas d'e-mail, l'administrateur est prévenu.
 * Aucun montant, aucune suppression.
 *
 * L8-5 — indemnité peut-être due : marqueur « à décider » ; l'e-mail (étape 5) est retenu,
 * et ni un report ni une session commencée n'en envoient.
 *
 * Retrait ancien (ou sans date) d'un accord noté hors outil : aucun e-mail ; la mission
 * n'est marquée que si une indemnité est à décider.
 */
async function fermerSansLettre(m: MissionLue, maintenant: Date): Promise<ResultatReevaluation> {
  const rien = { etape: "close", action: "rien" } as const;
  if (m.lettreBlocageMotif === MOTIF_FERMEE_SANS_LETTRE) return rien;
  if (DEJA_DECIDE.includes(m.lettreBlocageMotif ?? "")) return rien;
  // Un accord noté hors outil vaut un « J'accepte ».
  if (m.statut === "retiree" && m.reponduAt === null && !m.accordHorsOutilAt) return rien;
  if (m.statut === "retiree" && m.session.formateurPrincipalId === m.trainerId) return rien;
  const cause =
    m.statut === "retiree" && m.session.statut !== "annulee"
      ? "changement_formateur"
      : causeFermeture({
          sessionStatut: m.session.statut,
          affecte: m.statut !== "retiree" && m.session.formateurPrincipalId === m.trainerId,
        });
  if (cause === null) return rien;
  const commencee =
    m.session.dateDebut.getTime() <= maintenant.getTime() ||
    m.session.jours.some((j) => dateCivile(j.date) <= dateCivile(maintenant));
  const instant = await instantDuRetrait(m);
  const due = await indemnitePeutEtreDue(m, { instant, commencee, maintenant });
  const retraitAncien =
    m.statut === "retiree" &&
    m.reponduAt === null &&
    (instant === null ||
      maintenant.getTime() - instant.getTime() > DELAI_MAX_EMAIL_RETRAIT_HORS_OUTIL_MS);
  // Ni e-mail ni marqueur « formateur prévenu ».
  if (retraitAncien && !due) return rien;
  // Écriture CONDITIONNELLE : un seul passage gagne le droit de prévenir.
  const marque = await prisma.missionFormateur.updateMany({
    where: {
      id: m.id,
      lettreMissionId: null,
      OR: [
        { lettreBlocageMotif: null },
        { lettreBlocageMotif: { notIn: [MOTIF_FERMEE_SANS_LETTRE, ...DEJA_DECIDE] } },
      ],
    },
    data: {
      lettreBlocageMotif: due ? MOTIF_INDEMNITE_A_DECIDER : MOTIF_FERMEE_SANS_LETTRE,
      lettreBlocageNotifieAt: maintenant,
    },
  });
  if (marque.count !== 1) return rien;
  await journaliser(prisma, {
    action: "qualiopi.mission.fermee_sans_lettre",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: { cause },
    session: null,
  });
  if (cause === "session_reportee" || commencee) {
    if (due) {
      await alerterADecider(
        m,
        `mission fermée sans lettre (${commencee ? "session déjà commencée" : "session reportée"}), aucun e-mail au formateur`,
      );
      return { etape: "close", action: "mission_fermee" };
    }
    await alerter(
      `🗂️ Session ${m.session.numero} : mission fermée sans lettre (${
        commencee ? "session déjà commencée : à vous de décider" : "session reportée"
      }), aucun e-mail au formateur. ${lienFiche(m.sessionId)}`,
    );
    return { etape: "close", action: "mission_fermee" };
  }
  if (retraitAncien) {
    await alerterADecider(m, "retrait ancien sans lettre, aucun e-mail au formateur");
    return { etape: "close", action: "mission_fermee" };
  }
  // Étape 5 : sans lettre, indemnité annoncée. Étape 3 : aucune indemnité.
  const { gabarit, payload } = emailDeFermeture(m, cause, due ? 5 : 3);
  const issue = await envoyerFermeture(
    m,
    {
      gabarit,
      destinataire: m.trainer.email,
      entityType: "Trainer",
      entityId: m.trainerId,
      jobId: `${gabarit}-${m.id}`,
      payload,
    },
    due,
  );
  if (issue !== "deja_parti" && issue !== "sans_objet") await signalerEnvoi(m, gabarit, issue);
  if (due) {
    await alerterADecider(
      m,
      `mission fermée sans lettre à moins de 72 heures, ${sortDeLEmail(issue)}`,
    );
  } else {
    await alerter(
      `🗂️ Session ${m.session.numero} : mission fermée, aucune lettre n'avait été adressée. ${lienFiche(m.sessionId)}`,
    );
  }
  return { etape: "close", action: "mission_fermee" };
}

/**
 * Les missions d'AUTRES formateurs de la session dont une lettre vit encore.
 * Rend les lettres que la fermeture a GARDÉES (signée, session commencée,
 * course) : le générateur ne doit pas les annuler derrière elle.
 */
async function fermerLesEcartes(
  m: Pick<MissionLue, "sessionId" | "trainerId">,
  maintenant: Date,
): Promise<string[]> {
  const autres = await prisma.missionFormateur.findMany({
    where: {
      sessionId: m.sessionId,
      trainerId: { not: m.trainerId },
      role: "principal",
      statut: { in: [...STATUTS_FERMABLES] },
      lettreMission: { annuleeAt: null },
    },
    select: MISSION_SELECT,
  });
  const gardees: string[] = [];
  for (const a of autres) {
    if (a.trainer.statut !== "sous_traitant" || a.trainer.organismeSousTraitantId !== null) {
      continue;
    }
    const r = await fermerMission(a, maintenant);
    if (r.action !== "lettre_annulee" && a.lettreMissionId !== null) {
      gardees.push(a.lettreMissionId);
    }
  }
  return gardees;
}

/**
 * L8-5 — avant une lettre générée À LA MAIN depuis la console : les écartés sont
 * fermés par le moteur, comme avant une lettre automatique. Rend les lettres que
 * le générateur ne doit pas annuler. Moteur coupé : TOUTES les lettres vivantes
 * des autres formateurs, pour n'en annuler aucune en silence.
 */
export async function fermerEcartesAvantLettreManuelle(
  sessionId: string,
  trainerId: string,
  maintenant: Date,
): Promise<string[]> {
  if (await moteurAllume()) return fermerLesEcartes({ sessionId, trainerId }, maintenant);
  const vivantes = await prisma.documentGenere.findMany({
    where: { type: "lettre_mission", sessionId, trainerId: { not: trainerId }, annuleeAt: null },
    select: { id: true },
  });
  return vivantes.map((d) => d.id);
}

/** Motif système (fermé) d'annulation d'une lettre non signée devenue périmée. */
export const MOTIF_DATES_MODIFIEES = "Dates, lieu ou honoraires modifiés (dates_modifiees)";

/** Motif de rectification d'une lettre déjà signée (L11e, D-L7). */
export const MOTIF_RECTIFICATION = "Conditions de la mission modifiées (dates, lieu ou honoraires)";

/** Ce que la lettre résume, pour dire à F29 ce qui a changé. */
interface ResumeMission {
  readonly dates: ReadonlyArray<string>;
  readonly lieu: string;
  readonly honoraires: string;
}

function resumeDe(m: MissionLue, tarif: number): ResumeMission {
  const s = m.session;
  return {
    dates: journeesDuFormateur(s.jours, m.trainerId, s.sessionFormateurs)
      .map((j) => `${dateCivile(j.date)} ${j.heureDebut}-${j.heureFin}`)
      .sort(),
    lieu:
      s.lieuType === "distanciel"
        ? "distanciel"
        : [s.lieuAdresse, s.lieuCodePostal, s.lieuVille].filter(Boolean).join(" "),
    honoraires: `${tarif}/${forfaitSelonLieu(m.forfaitDeplacementParJourHtCents, s) ?? 0}`,
  };
}

function lireResume(metadata: unknown): ResumeMission | null {
  if (metadata === null || typeof metadata !== "object" || Array.isArray(metadata)) return null;
  const r = (metadata as Record<string, unknown>).resumeMission;
  if (r === null || typeof r !== "object") return null;
  const o = r as Record<string, unknown>;
  return Array.isArray(o.dates) && typeof o.lieu === "string" && typeof o.honoraires === "string"
    ? { dates: o.dates as string[], lieu: o.lieu, honoraires: o.honoraires }
    : null;
}

/** « les dates et le lieu » — repli générique si l'ancienne lettre ne le dit pas. */
export function ceQuiChange(avant: ResumeMission | null, apres: ResumeMission): string {
  if (avant === null) return "les dates, le lieu ou les honoraires";
  const parts = [
    ...(avant.dates.join() !== apres.dates.join() ? ["les dates"] : []),
    ...(avant.lieu !== apres.lieu ? ["le lieu"] : []),
    ...(avant.honoraires !== apres.honoraires ? ["les honoraires"] : []),
  ];
  if (parts.length === 0) return "les conditions de la lettre";
  return parts.length === 1 ? parts[0]! : `${parts.slice(0, -1).join(", ")} et ${parts.at(-1)}`;
}

/**
 * L11e — lettre PÉRIMÉE (empreinte différente : dates, horaires, lieu, tarif ou
 * forfait changés). Avant le début seulement. Non signée par le formateur :
 * remplacée (l'ancienne est annulée par le générateur). Signée : lettre
 * RECTIFICATIVE, l'ancienne gardée au registre. F29 dans les deux cas, Will
 * prévenu.
 */
async function rectifierLettre(
  m: MissionLue,
  etat: EtatMission,
  maintenant: Date,
): Promise<ResultatReevaluation> {
  const s = m.session;
  if (s.statut !== "planifiee" || s.dateDebut.getTime() <= maintenant.getTime()) {
    return { etape: "lettre_perimee", action: "rien" };
  }
  // La garde passe avant toute nouvelle lettre, rectificative comprise.
  if (etat.gardeRefus.length > 0) return { etape: "lettre_perimee", action: "rien" };
  // Signée = N'IMPORTE QUELLE lettre en vigueur du couple (une rectificative non
  // signée laisse la lettre d'origine signée en vigueur : le générateur exige
  // alors le motif).
  const signee =
    (await prisma.documentGenere.count({
      where: {
        type: "lettre_mission",
        sessionId: m.sessionId,
        trainerId: m.trainerId,
        annuleeAt: null,
        signatures: { some: { revokedAt: null, partie: "formateur" } },
      },
    })) > 0;
  const changements = ceQuiChange(
    lireResume(m.lettreMission?.metadata ?? null),
    resumeDe(m, etat.tarifEffectif),
  );
  return emettreLettre(m, etat.empreinteActuelle, etat.tarifEffectif, maintenant, {
    ...(signee ? { motif: MOTIF_RECTIFICATION } : {}),
    changements,
  });
}

type MissionLue = Prisma.MissionFormateurGetPayload<{ select: typeof MISSION_SELECT }>;

/** La lettre ne peut pas partir : dit à Will une fois par motif, jamais au formateur. */
async function refuserLettre(
  m: MissionLue,
  motif: string,
  etape: EtapeMission = "lettre_due",
): Promise<ResultatReevaluation> {
  if (motif !== m.lettreBlocageMotif) {
    await prisma.missionFormateur.update({
      where: { id: m.id },
      data: { lettreBlocageMotif: motif.slice(0, 500) },
    });
    await alerter(
      `📄 Session ${m.session.numero} : la lettre de mission ne peut pas être émise. ${lienFiche(m.sessionId)}`,
    );
  }
  return { etape, action: "lettre_refusee" };
}

/** Motif : une mission sans honoraires ni régime de TVA figés au choix. */
export const MOTIF_CONDITIONS_NON_FIGEES =
  "Honoraires ou régime de TVA non figés au choix : lettre à émettre depuis la console.";

/** Motif : plusieurs missions avec accord pour le même couple session/formateur. */
export const MOTIF_PLUSIEURS_ACCORDS =
  "Plusieurs accords pour cette session et ce formateur : à régler depuis la console.";

/** Un envoi qui n'est pas parti se dit : journal (codes) et alerte sans nom. */
async function signalerEnvoi(
  m: MissionLue,
  gabarit: string,
  issue: Awaited<ReturnType<typeof envoyer>>,
): Promise<void> {
  if (issue === "envoye" || issue === "en-validation") return;
  await journaliser(prisma, {
    action: "qualiopi.mission.envoi_non_parti",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: { gabarit, issue },
    session: null,
  });
  await alerter(
    `✉️ Session ${m.session.numero} : un e-mail au formateur n'est pas parti (${gabarit}, ${issue}). ${lienFiche(m.sessionId)}`,
  );
}

async function emettreLettre(
  m: MissionLue,
  empreinte: string,
  tarif: number,
  maintenant: Date,
  rectification?: { readonly motif?: string; readonly changements: string },
): Promise<ResultatReevaluation> {
  const etapeDepart: EtapeMission = rectification === undefined ? "lettre_due" : "lettre_perimee";
  // ARGENT — la lettre lit les conditions FIGÉES AU CHOIX, recopiées sur la
  // mission ; le moteur ne les recalcule ni ne les complète jamais. Une mission
  // qui n'en porte pas (proposée hors des cartes) ne reçoit pas de lettre
  // automatique : Will l'émet depuis la console.
  if (m.tarifHtCents === null || m.regimeTvaFige === null) {
    return refuserLettre(m, MOTIF_CONDITIONS_NON_FIGEES, etapeDepart);
  }
  // EXACTITUDE — deux accords pour le même couple (données d'avant le moteur,
  // ou course entre un renvoi et un « J'accepte ») : chaque lettre annulerait
  // celle de l'autre mission, à chaque passage. Rien n'est émis ; Will tranche.
  const autresAccords = await prisma.missionFormateur.count({
    where: {
      sessionId: m.sessionId,
      trainerId: m.trainerId,
      role: "principal",
      statut: { in: [...STATUTS_ACCORD_DONNE] },
      id: { not: m.id },
    },
  });
  if (autresAccords > 0) return refuserLettre(m, MOTIF_PLUSIEURS_ACCORDS, etapeDepart);
  // Fin de mission de l'ÉCARTÉ d'abord (08b §3.4 : avant l'émission de celle du
  // nouveau) : sa lettre non signée est fermée par le moteur, avec F30. Sinon le
  // générateur l'annulerait seul, sans prévenir le formateur.
  // Ce qu'elle a GARDÉ (lettre d'une session commencée, Will décide) n'est pas
  // annulé derrière elle par le générateur.
  const lettresAGarder = await fermerLesEcartes(m, maintenant);
  const r = await genererLettreMissionV2({
    sessionId: m.sessionId,
    trainerId: m.trainerId,
    // La lettre est liée à CETTE mission, jamais à une autre du couple.
    missionId: m.id,
    ...(rectification?.motif !== undefined ? { rectificationMotif: rectification.motif } : {}),
    // Une lettre non signée remplacée parce que ses conditions ont changé porte le
    // motif fermé `dates_modifiees` (08b §3.4), pas « remplacée ».
    ...(rectification !== undefined ? { motifAnnulation: MOTIF_DATES_MODIFIEES } : {}),
    ...(lettresAGarder.length > 0 ? { lettresAGarder } : {}),
    maintenant,
  });
  if (!r.ok) return refuserLettre(m, r.erreur, etapeDepart);
  // EXACTITUDE — la lettre liée à la mission est-elle bien celle qui vient
  // d'être émise ? Sinon : alerte et arrêt (aucune empreinte, aucun F26).
  const liee = await prisma.missionFormateur.findUnique({
    where: { id: m.id },
    select: { lettreMissionId: true },
  });
  if (liee?.lettreMissionId !== r.documentId) {
    await journaliser(prisma, {
      action: "qualiopi.mission.lettre_liee_ailleurs",
      targetType: "MissionFormateur",
      targetId: m.id,
      changes: { documentId: r.documentId },
      session: null,
    });
    await alerter(
      `🚨 Session ${m.session.numero} : la lettre émise n'est pas liée à la mission traitée, rien d'autre n'est fait. ${lienFiche(m.sessionId)}`,
    );
    return { etape: "lettre_due", action: "erreur" };
  }
  const doc = await prisma.documentGenere.findUnique({
    where: { id: r.documentId },
    select: { metadata: true },
  });
  const meta =
    doc?.metadata !== null && typeof doc?.metadata === "object" && !Array.isArray(doc?.metadata)
      ? (doc.metadata as Record<string, unknown>)
      : {};
  // L'empreinte, le résumé et la levée du blocage dans la même transaction.
  // Sans empreinte, la lettre ne serait plus jamais vue périmée : un échec se dit.
  try {
    await prisma.$transaction([
      prisma.documentGenere.update({
        where: { id: r.documentId },
        data: {
          metadata: {
            ...meta,
            empreinteMission: empreinte,
            resumeMission: resumeDe(m, tarif),
          } as never,
        },
      }),
      ...(m.lettreBlocageMotif !== null
        ? [
            prisma.missionFormateur.update({
              where: { id: m.id },
              data: { lettreBlocageMotif: null, lettreBlocageNotifieAt: null },
            }),
          ]
        : []),
    ]);
  } catch (err) {
    await journaliser(prisma, {
      action: "qualiopi.mission.empreinte_non_rangee",
      targetType: "MissionFormateur",
      targetId: m.id,
      changes: { documentId: r.documentId },
      session: null,
    });
    await alerter(
      `🚨 Session ${m.session.numero} : lettre émise, mais son empreinte n'est pas rangée (elle ne sera pas suivie). ${lienFiche(m.sessionId)}`,
    );
    console.error(
      `[moteur-mission] empreinte non rangée (mission ${m.id}) :`,
      err instanceof Error ? err.message : String(err),
    );
  }
  await journaliser(prisma, {
    action: "qualiopi.mission.lettre_emise",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: {
      documentId: r.documentId,
      numero: r.numero,
      automatique: true,
      ...(rectification !== undefined
        ? { rectification: true, signeeAvant: rectification.motif !== undefined }
        : {}),
    },
    session: null,
  });

  if (rectification !== undefined) {
    // F29 — la lettre rectifiée remplace la précédente ; Will est prévenu.
    const lien = lienEspaceFormateur();
    const issueF29 = await envoyer({
      gabarit: "formateur-lettre-rectifiee",
      destinataire: m.trainer.email,
      entityType: "Trainer",
      entityId: m.trainerId,
      jobId: `formateur-lettre-rectifiee-${r.documentId}`,
      payload: {
        prenom: m.trainer.prenom,
        ...(lien !== null ? { lien } : {}),
        valeurs: { intitulé: m.session.titreSession, "ce qui change": rectification.changements },
      },
    });
    await signalerEnvoi(m, "formateur-lettre-rectifiee", issueF29);
    await alerter(
      `📝 Session ${m.session.numero} : lettre de mission rectifiée (conditions modifiées). ${lienFiche(m.sessionId)}`,
    );
    return { etape: etapeDepart, action: "lettre_rectifiee" };
  }

  // F26 — la lettre est prête. Les montants et les journées sont CEUX DE LA
  // LETTRE (`r.annonce`), jamais recalculés ici : en co-animation, la lettre ne
  // porte que les journées du formateur.
  const jours = r.annonce.jours;
  // Le lieu s'écrit comme sur la lettre ; le forfait suit la règle de la
  // lettre et du paiement (à distance, aucun forfait).
  const distanciel = m.session.lieuType === "distanciel";
  const forfait = forfaitSelonLieu(m.forfaitDeplacementParJourHtCents, m.session);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (premier !== undefined && dernier !== undefined) {
    const { journees, demiJournees, totalHtCents } = r.annonce;
    // Lot C (M18) : le bouton ouvre la lettre elle-même (chemin sur la liste blanche).
    const lien = lienEspaceFormateur(`?lettre=${r.documentId}`);
    const issue = await envoyer({
      gabarit: "formateur-lettre-a-signer",
      destinataire: m.trainer.email,
      entityType: "Trainer",
      entityId: m.trainerId,
      jobId: `formateur-lettre-a-signer-${r.documentId}`,
      payload: {
        prenom: m.trainer.prenom,
        ...(lien !== null ? { lien } : {}),
        valeurs: {
          intitulé: m.session.titreSession,
          N: String(journees),
          M: String(demiJournees),
          "date de début": civileLongue(premier.date),
          "date de fin": civileLongue(dernier.date),
          lieu: distanciel
            ? "distance"
            : [m.session.lieuVille, m.session.lieuCodePostal].filter(Boolean).join(" ") ||
              "l'adresse indiquée dans la lettre",
          total: eurosCourts(totalHtCents).replace(/ €$/, ""),
          "le cas échéant":
            forfait !== null && forfait > 0
              ? `(${eurosCourts(forfait)} HT par journée)`
              : "(compris dans les honoraires)",
        },
      },
    });
    await signalerEnvoi(m, "formateur-lettre-a-signer", issue);
  }
  return { etape: "lettre_due", action: "lettre_emise" };
}

async function notifierBlocage(
  m: MissionLue,
  refus: ReadonlyArray<string>,
  maintenant: Date,
): Promise<ResultatReevaluation> {
  const motif = refus.join(" ").slice(0, 500);
  if (motif === m.lettreBlocageMotif) return { etape: "bloquee", action: "rien" };
  // F32 ne repart que si ce que le FORMATEUR doit fournir a changé.
  const avant = m.lettreBlocageMotif ?? "";
  const dejaDit = [...MANQUE_POUR_LE_FORMATEUR.keys()].filter((k) => avant.includes(k));
  await prisma.missionFormateur.update({
    where: { id: m.id },
    data: { lettreBlocageMotif: motif, lettreBlocageNotifieAt: maintenant },
  });
  await journaliser(prisma, {
    action: "qualiopi.mission.bloquee",
    targetType: "MissionFormateur",
    targetId: m.id,
    changes: { sessionId: m.sessionId, manques: refus.length },
    session: null,
  });
  // I6 — sans nom ni motif.
  await alerter(
    `⛔ Session ${m.session.numero} : mission acceptée mais bloquée (élément manquant). ${lienFiche(m.sessionId)}`,
  );
  // F32 — seulement ce que le formateur peut fournir lui-même.
  const pourLui = refus
    .map((r) => MANQUE_POUR_LE_FORMATEUR.get(r))
    .filter((x): x is string => x !== undefined);
  const memes =
    dejaDit.length === pourLui.length &&
    dejaDit.every((k) => pourLui.includes(MANQUE_POUR_LE_FORMATEUR.get(k)!));
  if (pourLui.length > 0 && !memes) {
    // Le numéro de déclaration se dépose dans « Mon dossier » ; le contrat se signe à l'accueil.
    const lien = lienEspaceFormateur(
      pourLui.includes(MANQUE_POUR_LE_FORMATEUR.get(MANQUES_MISSION.nda)!) ? "/dossier" : "",
    );
    await envoyer({
      gabarit: "formateur-mission-en-attente",
      destinataire: m.trainer.email,
      entityType: "Trainer",
      entityId: m.trainerId,
      // Une par motif : un motif nouveau a sa propre clé.
      jobId: `formateur-mission-en-attente-${m.id}-${maintenant.getTime()}`,
      payload: {
        prenom: m.trainer.prenom,
        ...(lien !== null ? { lien } : {}),
        valeurs: { motif: pourLui.join(", ") },
      },
    });
  }
  return { etape: "bloquee", action: "bloquee_notifiee" };
}

// ─────────────────────────────────────────────────────────────────────────────
// Réveils
// ─────────────────────────────────────────────────────────────────────────────

/** Une pièce engageante vient d'être intégralement signée : les missions acceptées de la session. */
export async function reevaluerMissionsDeLaSession(
  sessionId: string,
  cause: CauseReevaluation,
  maintenant: Date,
): Promise<number> {
  if (isStub() || !(await moteurAllume())) return 0;
  const missions = await prisma.missionFormateur.findMany({
    where: { sessionId, role: "principal", statut: { in: [...STATUTS_ACCORD_DONNE] } },
    select: { id: true },
  });
  for (const x of missions) await reevaluerMission(x.id, cause, maintenant);
  return missions.length;
}

/**
 * Lot E (M13) — une pièce du formateur vient d'être VALIDÉE en console : ses missions
 * acceptées à venir sont réévaluées (la garde relit la pièce, un blocage se lève sans
 * attendre le passage horaire). Même coupure que le moteur.
 */
export async function reevaluerMissionsDuFormateur(
  trainerId: string,
  maintenant: Date,
): Promise<number> {
  if (isStub() || !(await moteurAllume())) return 0;
  const missions = await prisma.missionFormateur.findMany({
    where: {
      trainerId,
      role: "principal",
      statut: { in: [...STATUTS_ACCORD_DONNE] },
      session: { statut: "planifiee", dateDebut: { gt: maintenant } },
    },
    select: { id: true },
  });
  for (const x of missions) await reevaluerMission(x.id, "passage", maintenant);
  return missions.length;
}

/**
 * Plafond d'ÉMISSIONS par passage (lettres émises ou rectifiées), sur le modèle
 * des passages planifiés du plan (plafond de 30 e-mails par passage). Il borne
 * ce qui PART, jamais ce qui est REVU : une mission en ordre ne prend pas de
 * place, et celles qui ont émis sortent de la liste au passage suivant.
 */
export const MISSIONS_PAR_PASSAGE = 30;

/**
 * La mission a-t-elle quelque chose à faire au passage ? Aucune lettre vivante
 * liée (à émettre, bloquée), ou une lettre du moteur (avec empreinte) dont
 * l'empreinte a changé (périmée). Une lettre sans empreinte (v1, manuelle) ou à
 * jour : rien.
 */
export function aQuelqueChoseAFaire(
  lettre: { readonly annuleeAt: Date | null; readonly metadata: unknown } | null,
  empreinteActuelle: string,
): boolean {
  if (lettre === null || lettre.annuleeAt !== null) return true;
  const rangee = empreinteDeMetadata(lettre.metadata);
  return rangee !== null && rangee !== empreinteActuelle;
}

/** Le moteur ne travaille que de 8 h à 19 h, heure de Paris (décision 59). */
export function dansLaFenetre(maintenant: Date): boolean {
  const heure = Number(
    new Intl.DateTimeFormat("fr-FR", { hour: "numeric", hour12: false, timeZone: "Europe/Paris" })
      .formatToParts(maintenant)
      .find((p) => p.type === "hour")?.value ?? "0",
  );
  return heure >= 8 && heure < 19;
}

/**
 * Passage horaire (filet) : les missions acceptées d'indépendants, à venir,
 * les plus proches d'abord : lettre à émettre, ou à rectifier (L11e).
 */
export async function passerMoteurMissions(maintenant: Date): Promise<{
  reevaluees: number;
  lettres: number;
}> {
  const bilan = { reevaluees: 0, lettres: 0 };
  if (isStub() || !dansLaFenetre(maintenant) || !(await moteurAllume())) return bilan;
  // Lecture en lot de TOUTES les missions acceptées à venir ; seules celles qui
  // ont quelque chose à faire sont réévaluées, les plus proches d'abord.
  const missions = await prisma.missionFormateur.findMany({
    where: {
      role: "principal",
      statut: { in: [...STATUTS_ACCORD_DONNE] },
      trainer: { statut: "sous_traitant", organismeSousTraitantId: null },
      session: { statut: "planifiee", dateDebut: { gt: maintenant } },
    },
    orderBy: [{ session: { dateDebut: "asc" } }, { id: "asc" }],
    select: {
      id: true,
      ...EMPREINTE_SELECT,
      lettreMission: { select: { annuleeAt: true, metadata: true } },
    },
  });
  // Fin de mission (L11e) : missions dont l'accord était donné, qui ne tiennent
  // plus (formateur remplacé ou retiré, session annulée ou reportée), et dont une
  // lettre vit encore. Une lettre signée déjà signalée à Will n'est plus relue.
  const fermees = await prisma.missionFormateur.findMany({
    where: {
      role: "principal",
      statut: { in: [...STATUTS_FERMABLES] },
      trainer: { statut: "sous_traitant", organismeSousTraitantId: null },
      // Une lettre vivante, ou (lot C, M11) aucune lettre : la mission accordée puis
      // fermée prévient quand même le formateur.
      OR: [
        { lettreMission: { annuleeAt: null } },
        // (jamais répondu = rien accepté : une proposition retirée n'est pas une mission)
        {
          lettreMissionId: null,
          OR: [{ reponduAt: { not: null } }, { accordHorsOutilAt: { not: null } }],
        },
        // L8-5 — lettre annulée à la main : l'indemnité reste à juger.
        {
          lettreMission: { annuleeAt: { not: null }, annuleePar: { not: "system" } },
          OR: [{ reponduAt: { not: null } }, { accordHorsOutilAt: { not: null } }],
        },
      ],
      // Une session terminée n'appelle plus d'e-mail : aucun envoi rétroactif.
      session: { dateFin: { gt: maintenant } },
      AND: [
        {
          OR: [
            { lettreBlocageMotif: null },
            {
              lettreBlocageMotif: {
                notIn: [MOTIF_FERMEE_LETTRE_SIGNEE, MOTIF_FERMEE_SANS_LETTRE, ...DEJA_DECIDE],
              },
            },
          ],
        },
      ],
    },
    orderBy: [{ session: { dateDebut: "asc" } }, { id: "asc" }],
    select: {
      id: true,
      trainerId: true,
      statut: true,
      session: { select: { statut: true, formateurPrincipalId: true } },
    },
  });
  const vus = new Set<string>();
  const aFaire = missions
    .filter((x) => aQuelqueChoseAFaire(x.lettreMission, empreinteDeLaMission(x).empreinte))
    .filter((x) => !vus.has(x.id) && vus.add(x.id) !== undefined);
  // Les fermetures ont leur propre plafond, APRÈS les émissions : un arriéré
  // ne retarde jamais la lettre d'une session imminente.
  const aFermer = fermees
    .filter((x) =>
      // Retirée puis réaffectée à la même personne : rien à fermer, jamais
      // relue à chaque passage.
      x.statut === "retiree"
        ? x.session.formateurPrincipalId !== x.trainerId
        : causeFermeture({
            sessionStatut: x.session.statut,
            affecte: x.session.formateurPrincipalId === x.trainerId,
          }) !== null,
    )
    .filter((x) => !vus.has(x.id));
  for (const x of aFaire) {
    if (bilan.lettres >= MISSIONS_PAR_PASSAGE) {
      // Le plafond d'émissions est atteint : le reste part au passage suivant.
      console.warn(
        `[moteur-mission] ${MISSIONS_PAR_PASSAGE} lettres émises dans ce passage : ${
          aFaire.length - bilan.reevaluees
        } missions attendent le suivant.`,
      );
      break;
    }
    const r = await reevaluerMission(x.id, "passage", maintenant);
    bilan.reevaluees += 1;
    // Une réévaluation en erreur a pu émettre un document : elle compte aussi.
    if (
      r.action === "lettre_emise" ||
      r.action === "lettre_rectifiee" ||
      r.action === "lettre_annulee" ||
      r.action === "erreur"
    ) {
      bilan.lettres += 1;
    }
  }
  let fermetures = 0;
  for (const x of aFermer) {
    if (fermetures >= MISSIONS_PAR_PASSAGE) break;
    const r = await reevaluerMission(x.id, "passage", maintenant);
    bilan.reevaluees += 1;
    if (r.action === "lettre_annulee" || r.action === "mission_fermee" || r.action === "erreur") {
      fermetures += 1;
    }
  }
  return bilan;
}
