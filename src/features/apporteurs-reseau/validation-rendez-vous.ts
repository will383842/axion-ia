/**
 * Réseau d'apporteurs — lot 6 de la « validation par rendez-vous » : la VALIDATION par le dirigeant.
 *
 * L'outil PROPOSE (lot 5), le dirigeant VALIDE : rien ici ne se déclenche seul. Ce module n'est
 * appelé que par les actions de la console, réservées aux administrateurs.
 *
 *   · `validerParRendezVous` : « il a eu lieu ». Une seule transaction sérialisable ; les écritures
 *     sont conditionnelles (`valideeAt` vide), donc un double clic = une validation, une annonce.
 *   · `ecarterProposition` : écarte une proposition du rapprochement. NE SUPPRIME JAMAIS : la ligne
 *     reste (`ecarteeAt`), et le rapprochement ne la recrée pas (`skipDuplicates`).
 *
 * Gardes (toutes refaites DANS la transaction) : interrupteur allumé, présentation « réservée » avec
 * une réservation « rendez_vous » ouverte, apporteur au contrat `signe` à la version ≥ 2.8, rendez-vous
 * recevable (règle du lot 2 : pris dans les 60 jours après la saisie, tenu après sa prise, pas dans
 * le futur), et AUCUNE autre déclaration, d'un autre apporteur, qui occupe encore le même périmètre
 * (plus ancienne, ou déjà validée). Jamais deux apporteurs pour une même entreprise.
 *
 *   · apporteur RÉSILIÉ entre la saisie et le rendez-vous : refus, sauf si le contrat maintient ses
 *     réservations jusqu'à leur terme (`lireAttributionsMaintenues`) ;
 *   · apporteur RETIRÉ du réseau : permis, avec un avertissement (le retrait ne résilie rien) ;
 *   · apporteur en PRÉAVIS (contrat toujours `signe`) : permis.
 *
 *   · présentation SANS ligne de réservation (contrat signé avant la 2.8) : refus, sauf si le contrat en vigueur
 *     à la date de PRISE du rendez-vous vaut attribution par la réservation (`termeSansLigne`). La ligne naît
 *     alors ICI, déjà validée : créée plus tôt, elle arrêterait la confirmation par le silence.
 *
 * Aucun texte n'est écrit ici à l'extérieur : l'e-mail à l'apporteur est celui, existant, de
 * `annoncerAttribution` (une fois par `jobId`).
 *
 * ⚠️ Atteint aussi par les tests sans `server-only` ; aucune donnée personnelle journalisée.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../prisma/generated/client";

import {
  MESSAGE_CONFLIT_RATTRAPAGE,
  alerterConflitRattrapage,
  rattrapageEnConflit,
} from "./conflit-rattrapage";
import { annoncerAttribution } from "./attribution-annonce";
import { annoncerPropositionEcarte } from "./ecart-annonce";
import { lireAvenantEnregistre, lireAvenantsEnregistres } from "./avenant/depot";
import { idsPriseDeContactRebondie } from "./rebonds";
import {
  dateConfirmationTaciteAvecContact,
  dateConfirmationTaciteSansContact,
  finDuNiemeJourParis,
  versionContratSignee,
} from "./regles";
import { lireAttributionsMaintenues } from "./resiliation";
import { lireEtablissements, memePerimetre } from "./etablissement-presentation";
import { priseEnChargeSocieteOccupe, type DbSociete } from "./occupation";
import { validationParRendezVousActive } from "./interrupteur-rendez-vous";
import { reservationSuffitActive } from "./interrupteur-reservation-suffit";
import { optionsFenetre, versReservationProvisoire } from "./regle-attribution";
import { lireFenetrePage, lireFenetrePageDuRendezVous, type DbFenetre } from "./fenetre-page";
import { lireReceptionAppel, type DbReceptionAppel } from "./reception-appel";
import {
  type MotifRendezVousRefuse,
  finDeProtectionRendezVous,
  finReservation,
  modeDeValidation,
  presentationOccupe,
  rendezVousRecevable,
  versionAuMoins,
} from "./regle-attribution";
import {
  lireIdsEnGrace,
  REGLE_RESERVATION,
  regleAvecRendezVous,
  tableAbsente,
} from "./reservation-presentation";
import { heureConsole, lireSourceRendezVous, rendezVousNonTenu } from "./statut-rendez-vous";

/**
 * Présentation encore en attente et SANS ligne de réservation : le terme (fin du 60e jour) sous lequel juger un
 * rendez-vous pris à `prisAt`, ou `null` si l'ancienne règle demeure. Il faut un contrat signé avant la 2.8 et un
 * avenant 2.11 ou plus en vigueur à la date de PRISE (art. 13.5, exception a). Pur, partagé avec le rapprochement.
 */
export function termeSansLigne(e: {
  signature: unknown;
  /** Les avenants ENREGISTRÉS de l'apporteur. */
  avenant: unknown;
  recueAt: Date;
  prisAt: Date;
  reservationSuffit: boolean;
}): Date | null {
  if (versionContratSignee(e.signature) === null || versionAuMoins(e.signature, "2.8")) return null;
  const mode = modeDeValidation({ ...e, regleLigne: "" });
  return mode === "reservation" ? finReservation(e.recueAt) : null;
}

/** Date à laquelle le silence confirme une présentation sans ligne (art. 3.2 des contrats d'avant la 2.8). */
export function dateDuSilence(p: { contactEnvoyeAt: Date | null; recueAt: Date }): Date {
  return p.contactEnvoyeAt
    ? dateConfirmationTaciteAvecContact(p.contactEnvoyeAt, p.recueAt)
    : dateConfirmationTaciteSansContact(p.recueAt);
}

/**
 * La date de prise connue d'un rendez-vous. Rencontre saisie à la main : la seule date connue est celle de la SAISIE,
 * mais un rendez-vous déjà passé a forcément été pris avant de se tenir.
 */
export function prisAuPlusTard(r: {
  rendezVousCle: string;
  prisAt: Date;
  rendezVousAt: Date | null;
}): Date {
  return r.rendezVousCle.startsWith("rencontre:") &&
    r.rendezVousAt &&
    r.rendezVousAt.getTime() < r.prisAt.getTime()
    ? r.rendezVousAt
    : r.prisAt;
}

/**
 * Parmi ces présentations SANS ligne, celles dont un rendez-vous réservé à temps (avant la date du silence) attend
 * encore une décision. La confirmation habituelle attend cette décision : écarté, elle reprend, dates comprises.
 */
export async function lireRendezVousADecider(ids: readonly string[]): Promise<Set<string>> {
  const sortie = new Set<string>();
  if (ids.length === 0 || !validationParRendezVousActive() || !reservationSuffitActive())
    return sortie;
  let propositions: Array<{
    presentationId: string;
    rendezVousCle: string;
    prisAt: Date;
    rendezVousAt: Date | null;
  }>;
  try {
    propositions = await prisma.propositionRendezVousPresentation.findMany({
      where: { presentationId: { in: [...ids] }, ecarteeAt: null, retenueAt: null },
      select: { presentationId: true, rendezVousCle: true, prisAt: true, rendezVousAt: true },
    });
  } catch (err) {
    if (tableAbsente(err)) return sortie;
    throw err;
  }
  if (propositions.length === 0) return sortie;
  const presentations = await prisma.presentationEntreprise.findMany({
    where: { id: { in: [...new Set(propositions.map((x) => x.presentationId))] } },
    select: {
      id: true,
      apporteurId: true,
      recueAt: true,
      contactEnvoyeAt: true,
      apporteur: { select: { signatureApporteur: true } },
    },
  });
  const avenants = await lireAvenantsEnregistres([
    ...new Set(presentations.map((p) => p.apporteurId)),
  ]);
  // Un contact revenu en erreur suspend le silence (art. 3.2) : sa date ne départage plus rien.
  const rebonds = await idsPriseDeContactRebondie(presentations.map((p) => p.id));
  for (const p of presentations) {
    const silence = dateDuSilence(p).getTime();
    for (const proposition of propositions) {
      if (proposition.presentationId !== p.id) continue;
      const prisAt = prisAuPlusTard(proposition);
      if (!rebonds.has(p.id) && prisAt.getTime() >= silence) continue;
      const terme = termeSansLigne({
        signature: p.apporteur?.signatureApporteur,
        avenant: avenants.get(p.apporteurId) ?? null,
        recueAt: p.recueAt,
        prisAt,
        reservationSuffit: true,
      });
      if (terme && prisAt.getTime() <= terme.getTime()) sortie.add(p.id);
    }
  }
  return sortie;
}

const UUID_ADMIN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type SourceValidation = "calendly" | "rencontre" | "saisie" | "commande";

interface SaisieCommune {
  presentationId: string;
  /** Quand il a EU LIEU (pour une proposition : relu à la source, qui l'emporte). */
  tenuAt: Date;
  source: SourceValidation;
  /** Canal d'une saisie manuelle ; inscrit au journal. */
  canal?: "telephone" | "sur_place" | "annule_par_axion";
  /** L'administrateur qui valide (identifiant seul). */
  acteurId: string;
  /** Motif d'une saisie manuelle (texte court), écrit dans `validationMotif`. */
  motif?: string;
}

/**
 * Deux formes, jamais mélangées :
 *   · une PROPOSITION de l'outil : `rendezVousCle` + `propositionId`. La date de PRISE est celle de
 *     la proposition, relue DANS la transaction (jamais `capturedAt`, jamais le client) ;
 *   · une SAISIE manuelle : pas de clé, la date de prise est obligatoire.
 */
export type SaisieValidation = SaisieCommune &
  (
    | {
        rendezVousCle: string;
        propositionId: string;
        /**
         * Ignorée sauf pour la source « rencontre » (une rencontre n'a pas de date de prise
         * fiable : le dirigeant la saisit). Pour toute autre source, la date de prise est celle de
         * la proposition.
         */
        prisAt?: Date;
      }
    | { rendezVousCle: null; prisAt: Date; propositionId?: undefined }
  );

export type ResultatValidation =
  { ok: true; message: string; avertissements: string[] } | { ok: false; message: string };

export const MESSAGE_INTERRUPTEUR_ETEINT =
  "La validation par rendez-vous n'est pas active : rien ne peut être validé ici.";

const MESSAGES_MOTIF: Readonly<Record<MotifRendezVousRefuse, string>> = {
  pris_avant_saisie:
    "Ce rendez-vous a été pris AVANT la saisie de l'entreprise : il ne la valide pas (contrat 2.8).",
  pris_apres_reservation:
    "Ce rendez-vous a été pris plus de 60 jours après la saisie : la réservation était terminée.",
  pas_encore_tenu: "Ce rendez-vous n'a pas encore eu lieu : on ne valide qu'un rendez-vous tenu.",
  tenu_avant_prise: "La date du rendez-vous tenu précède sa prise : saisie incohérente.",
  tenu_avant_declaration:
    "Ce rendez-vous a eu lieu avant la déclaration : il ne la valide pas (avenant Demandes reçues par votre page).",
  non_fixe_a_l_avance:
    "Ce rendez-vous n'a pas été fixé à l'avance : il ne valide pas la déclaration (avenant Demandes reçues par votre page).",
};

export function messageMotifRefuse(motif: MotifRendezVousRefuse): string {
  return MESSAGES_MOTIF[motif];
}

/** Réservé à la console : le nom de la Société y est permis (jamais côté apporteur). */
export const MESSAGE_SOCIETE_PREMIERE =
  "La Société avait pris cette entreprise en charge avant cette déclaration : répondez « Pas disponible » à cet apporteur.";

export const MESSAGE_AUTRE_APPORTEUR =
  "Une autre déclaration, d'un autre apporteur, occupe encore cette entreprise (plus ancienne ou déjà validée) : une entreprise n'a jamais deux apporteurs. Rien n'est validé.";

export const MESSAGE_RDV_NON_TENU =
  "Ce rendez-vous a été annulé, reporté, ou le client ne s'est pas présenté : il n'a pas eu lieu et ne valide pas l'entreprise. S'il a été annulé par Axion-IA.com, il est réputé tenu : saisissez-le à la main, type « Annulé par Axion-IA.com ».";

export const MESSAGE_PREMIER_RDV_RESERVATION =
  "Une réservation plus ancienne est proposée pour cette présentation : c'est la PREMIÈRE réservation qui valide (elle fixe le départ des 6 mois). Validez celle-là. Si elle n'est pas recevable, écartez-la d'abord, puis validez celle-ci.";

export const MESSAGE_RDV_INTROUVABLE =
  "Le rendez-vous désigné est introuvable à la source : rien n'est validé.";

export const MESSAGE_PREMIER_RDV =
  "Un rendez-vous plus ancien, déjà tenu, est proposé pour cette présentation : c'est le PREMIER rendez-vous tenu qui valide (il fixe le départ des 6 mois). Validez celui-là. S'il n'est pas recevable (pris avant la saisie de cette entreprise, par exemple), écartez-le d'abord, puis validez celui-ci.";

/**
 * Une déclaration plus ancienne, d'un autre apporteur, a un rendez-vous pris pendant sa réservation
 * puis annulé, reporté ou manqué : elle passe en premier et attend la décision du dirigeant. Le
 * message NOMME cette déclaration (date de saisie, telle que la console l'affiche) : la proposition
 * sur laquelle on a cliqué n'est pas en cause et ne doit pas être écartée à sa place.
 */
export function messageAncienRdvAnnule(saisies: Date[]): string {
  const dates = [...saisies]
    .sort((x, y) => x.getTime() - y.getTime())
    .map((d) => `saisie le ${heureConsole(d)}`)
    .join(" ; ");
  return `Rien n'est validé. Une déclaration plus ancienne de cette entreprise, faite par un autre apporteur (${dates}), a un rendez-vous pris pendant sa réservation puis annulé, reporté ou manqué : elle passe en premier et attend votre décision. Décidez d'abord pour CETTE déclaration-là (ligne marquée annulée, plus haut) : si Axion-IA.com a annulé ce rendez-vous, saisissez-le pour elle (« Annulé par Axion-IA.com »). La proposition sur laquelle vous venez de cliquer n'est pas en cause.`;
}

/**
 * Art. 3.2 / 3.5 : pendant les 30 jours qui suivent le terme de la réservation provisoire, personne
 * d'autre ne peut déclarer l'entreprise. Une déclaration plus récente, saisie dans cette fenêtre,
 * ne prive donc jamais la plus ancienne (encore « en attente ») de son entreprise.
 */
export const JOURS_APRES_RESERVATION = 30;

export function messageAncienneEnGrace(saisies: Date[]): string {
  const dates = [...saisies]
    .sort((x, y) => x.getTime() - y.getTime())
    .map((d) => `saisie le ${heureConsole(d)}`)
    .join(" ; ");
  return `Rien n'est validé. Une déclaration plus ancienne de cette entreprise, faite par un autre apporteur (${dates}), est encore en attente : pendant les ${JOURS_APRES_RESERVATION} jours qui suivent la fin de sa réservation, personne d'autre ne peut déclarer cette entreprise. Elle passe en premier ; décidez d'abord pour elle.`;
}

const MESSAGE_SANS_PROPOSITION = "Rendez-vous sans proposition : rien n'est validé.";

const MESSAGE_AVANT_LA_REGLE =
  "Cette présentation est d'avant la règle par rendez-vous : elle suit la confirmation habituelle.";

const MESSAGE_CONCURRENCE =
  "Une autre validation est en cours sur cette entreprise : réessayez dans un instant.";

export const MESSAGE_RDV_DEJA_UTILISE =
  "Ce rendez-vous a déjà validé une autre entreprise : écartez cette proposition.";

/** Refus de l'index unique « un rendez-vous ne valide qu'une entreprise » (et non d'un double clic). */
function rendezVousDejaUtilise(err: unknown): boolean {
  const cible = (err as { meta?: { target?: unknown } } | null)?.meta?.target;
  return (Array.isArray(cible) ? cible : [cible]).some(
    (c) => typeof c === "string" && c.includes("rendez_vous_cle"),
  );
}

export const MESSAGE_DEJA_VALIDEE = "Cette entreprise est déjà validée : rien de plus à faire.";

/** Sortie anticipée de la transaction : le refus voyage comme valeur, la transaction s'annule. */
class Refus extends Error {
  constructor(
    readonly refus: string,
    /** Rattrapage refusé parce qu'une AUTRE déclaration occupe l'entreprise : Williams tranche. */
    readonly conflit: boolean = false,
  ) {
    super(refus);
  }
}

function dateValide(d: unknown): d is Date {
  return d instanceof Date && !Number.isNaN(d.getTime());
}

/**
 * « Il a eu lieu » : valide la présentation au rendez-vous indiqué. Voir l'en-tête du fichier.
 * `maintenant` sert aux comparaisons (un rendez-vous dans le futur n'est jamais « tenu »).
 */
export async function validerParRendezVous(
  e: SaisieValidation,
  maintenant: Date = new Date(),
): Promise<ResultatValidation> {
  if (!validationParRendezVousActive()) return { ok: false, message: MESSAGE_INTERRUPTEUR_ETEINT };
  // Dates illisibles : refus net (elles ne doivent jamais ouvrir six mois de protection).
  if (!dateValide(e.tenuAt) || !dateValide(maintenant))
    return { ok: false, message: "Date du rendez-vous illisible." };
  // Toute saisie MANUELLE exige un motif écrit : `validationMotif` est obligatoire pour la source
  // « saisie » (les autres sources sont relues à l'outil, qui fait foi sans motif).
  if (e.source === "saisie" && !(e.motif?.trim() ?? ""))
    return { ok: false, message: "Indiquez le motif de cette saisie (en quelques mots)." };
  if (e.rendezVousCle) {
    // Une clé de rendez-vous sans proposition : on ne sait pas de quelle date de prise il s'agit.
    if (!e.propositionId) return { ok: false, message: MESSAGE_SANS_PROPOSITION };
  } else if (!dateValide(e.prisAt)) {
    return { ok: false, message: "Date de prise du rendez-vous illisible." };
  }

  // La table des avenants peut ne pas exister (migration pas encore passée). Sous Postgres,
  // rattraper une erreur P2021 DANS une transaction l'annule (25P02) : on lit donc l'avenant
  // AVANT, avec le client normal, et seulement pour un contrat antérieur à 2.8 (le seul cas où
  // un avenant enregistré peut changer le verdict).
  const presentationAvant = await prisma.presentationEntreprise.findUnique({
    where: { id: e.presentationId },
    select: {
      apporteurId: true,
      apporteur: { select: { statut: true, signatureApporteur: true } },
    },
  });
  const maintenue =
    presentationAvant?.apporteur.statut === "resilie" &&
    (await lireAttributionsMaintenues(presentationAvant.apporteurId));
  // Lot 5b : l'avenant n° 2 (2.11) se lit aussi pour un contrat 2.8 / 2.9, interrupteur 5b allumé.
  const reservationSuffit = reservationSuffitActive();
  const avenant =
    presentationAvant &&
    (!versionAuMoins(presentationAvant.apporteur.signatureApporteur, "2.8") ||
      (reservationSuffit &&
        !versionAuMoins(presentationAvant.apporteur.signatureApporteur, "2.11")))
      ? await lireAvenantEnregistre(presentationAvant.apporteurId)
      : null;

  // Présentation sans ligne : possible seulement pour un contrat signé avant la 2.8 qui porte un avenant.
  const exceptionPossible =
    reservationSuffit &&
    avenant !== null &&
    !versionAuMoins(presentationAvant?.apporteur.signatureApporteur, "2.8");
  // Un contact revenu en erreur suspend la confirmation par le silence (art. 3.2).
  const rebond =
    exceptionPossible &&
    (await idsPriseDeContactRebondie([e.presentationId])).has(e.presentationId);

  const avertissements: string[] = [];
  let retire = false;
  let rattrapage = false;
  // « tenu » : les 6 mois partent du rendez-vous ; « reservation » (2.11) : de sa réservation.
  let mode = "tenu" as "tenu" | "reservation";
  try {
    await prisma.$transaction(
      async (tx) => {
        const p = await tx.presentationEntreprise.findUnique({
          where: { id: e.presentationId },
          select: {
            id: true,
            apporteurId: true,
            siren: true,
            statut: true,
            recueAt: true,
            contactEnvoyeAt: true,
            confirmeeAt: true,
            apporteur: { select: { statut: true, signatureApporteur: true } },
          },
        });
        if (!p) throw new Refus("Présentation introuvable.");
        if (p.statut === "confirmee") throw new Refus(MESSAGE_DEJA_VALIDEE);
        const MESSAGE_SEULE_EN_ATTENTE = "Seule une présentation « en attente » peut être validée.";
        if (p.statut !== "reservee" && p.statut !== "terminee")
          throw new Refus(MESSAGE_SEULE_EN_ATTENTE);

        const ligne = await tx.presentationReservation.findUnique({
          where: { presentationId: p.id },
          select: { regle: true, reserveeJusquAt: true, echueAt: true, valideeAt: true },
        });
        if (ligne ? !regleAvecRendezVous(ligne.regle) : !exceptionPossible)
          throw new Refus(MESSAGE_AVANT_LA_REGLE);
        const reservation = ligne ?? {
          regle: "", // aucune règle figée à la saisie : seul le contrat à la date de prise décide
          reserveeJusquAt: finReservation(p.recueAt),
          echueAt: null,
          valideeAt: null,
        };
        if (reservation.valideeAt) throw new Refus(MESSAGE_DEJA_VALIDEE);
        // Rattrapage : une réservation ÉCHUE sans validation (présentation `terminee`, jamais
        // confirmée) se valide encore si le rendez-vous a été PRIS avant le terme. Une `terminee`
        // sans échéance (résiliation) ou déjà confirmée une fois ne se rattrape jamais.
        rattrapage = p.statut === "terminee";
        if (rattrapage && (!reservation.echueAt || p.confirmeeAt))
          throw new Refus(MESSAGE_SEULE_EN_ATTENTE);
        if (!rattrapage && reservation.echueAt)
          throw new Refus("La réservation de cette entreprise est terminée : rien à valider.");

        // Apporteur : contrat « signé » (le préavis en fait toujours partie) ET à la version 2.8. Une présentation
        // coupée par une résiliation est `terminee` sans échéance : déjà refusée plus haut, maintien ou non.
        if (p.apporteur.statut === "resilie" && !maintenue)
          throw new Refus(
            "Le contrat de cet apporteur est terminé : l'entreprise ne peut plus lui être attribuée.",
          );
        if (p.apporteur.statut !== "signe" && p.apporteur.statut !== "resilie")
          throw new Refus(
            "Cet apporteur n'a pas de contrat signé : rien ne peut lui être attribué.",
          );
        // Un avenant 2.8 ENREGISTRÉ compte aussi, SANS condition de date d'effet : une présentation
        // basculée est antérieure à l'effet mais porte déjà la ligne « rendez_vous » exigée plus haut.
        // (Lu AVANT la transaction : voir plus haut, P2021 / 25P02.)
        if (!versionAuMoins(p.apporteur.signatureApporteur, "2.8", avenant))
          throw new Refus(
            versionContratSignee(p.apporteur.signatureApporteur) === null
              ? "La version du contrat signé n'est pas enregistrée : la validation attend. Prévenez l'équipe technique."
              : "Le contrat signé de cet apporteur est antérieur à la version 2.8 : il suit la confirmation habituelle.",
          );
        // Retiré du réseau : permis (le retrait ne résilie rien), mais le dirigeant le sait.
        try {
          const retrait = await tx.apporteurReseauRetrait.findFirst({
            // Plan 39-2 : une fiche remise dans le réseau (remisLe daté) n'est plus classée.
            where: { apporteurId: p.apporteurId, remisLe: null },
            select: { apporteurId: true },
          });
          if (retrait) {
            retire = true;
            avertissements.push(
              "Cet apporteur est retiré du réseau (son contrat n'est pas résilié) : la validation est permise.",
            );
          }
        } catch (err) {
          if (!tableAbsente(err)) throw err;
        }

        // 🔑 La PROPOSITION est relue ici : écartée, retenue, ou d'une autre présentation, on ne
        // valide pas. La date de PRISE est la sienne (lot 5 : `invitee.created_at`), jamais celle
        // de la source (`capturedAt` = création de NOTRE ligne, sans rapport avec la prise).
        // Seuls le statut et la date de TENUE sont relus à la source : un rendez-vous affiché « à
        // traiter » peut avoir été annulé, reporté ou marqué absent depuis.
        let prisAt: Date;
        let prisAtSaisi = false;
        let tenuAt = e.tenuAt;
        // Lot 5b : « tenu » (règle actuelle) ou « reservation » (la réservation suffit), jugé à la date
        // de PRISE. Interrupteur 5b éteint : toujours « tenu », comportement inchangé.
        mode = "tenu";
        const jugerMode = (pris: Date) =>
          modeDeValidation({
            regleLigne: reservation.regle,
            signature: p.apporteur.signatureApporteur,
            avenant,
            prisAt: pris,
            reservationSuffit,
          });
        if (e.rendezVousCle) {
          const pr = await tx.propositionRendezVousPresentation.findUnique({
            where: { id: e.propositionId },
            select: {
              presentationId: true,
              rendezVousCle: true,
              prisAt: true,
              ecarteeAt: true,
              retenueAt: true,
            },
          });
          if (!pr || pr.ecarteeAt || pr.retenueAt)
            throw new Refus("Cette proposition a déjà été traitée.");
          if (pr.presentationId !== p.id || pr.rendezVousCle !== e.rendezVousCle)
            throw new Refus(MESSAGE_SANS_PROPOSITION);
          if (!dateValide(pr.prisAt)) throw new Refus("Date de prise du rendez-vous illisible.");
          prisAt = pr.prisAt;
          // Rencontre : la date de prise saisie par le dirigeant remplace celle de la proposition,
          // puis passe par `rendezVousRecevable` comme toute autre (pris_avant_saisie / pris_apres_reservation).
          if (e.source === "rencontre" && e.rendezVousCle.startsWith("rencontre:")) {
            if (e.prisAt !== undefined) {
              if (!dateValide(e.prisAt)) throw new Refus("Date de prise du rendez-vous illisible.");
              prisAt = e.prisAt;
              prisAtSaisi = true;
            }
          }
          mode = jugerMode(prisAt);
          const src = await lireSourceRendezVous(tx, e.rendezVousCle);
          if (!src) throw new Refus(MESSAGE_RDV_INTROUVABLE);
          // Mode « reservation » : annulé, reporté ou absent ne change rien (décision 1, Q2).
          if (mode === "tenu") {
            if (rendezVousNonTenu(src)) throw new Refus(MESSAGE_RDV_NON_TENU);
            if (src.tenuAt) tenuAt = src.tenuAt;
          }
        } else {
          prisAt = e.prisAt as Date; // lisibilité vérifiée en tête de fonction
          mode = jugerMode(prisAt);
        }
        if (!ligne) {
          const silenceAt = dateDuSilence(p);
          if (
            !termeSansLigne({
              signature: p.apporteur.signatureApporteur,
              avenant,
              recueAt: p.recueAt,
              prisAt,
              reservationSuffit,
            }) ||
            // Acquise par le silence avant la prise : elle n'était plus en attente.
            (!rebond && silenceAt.getTime() <= prisAt.getTime())
          )
            throw new Refus(MESSAGE_AVANT_LA_REGLE);
        }
        // Départ des 6 mois : la RÉSERVATION en mode « reservation » (art. 3.4 de la 2.11), la tenue sinon.
        const debutProtection = mode === "reservation" ? prisAt : tenuAt;

        // Recevabilité du rendez-vous (règle du lot 2).
        const recevable = rendezVousRecevable({
          recueAt: p.recueAt,
          reserveeJusquAt: reservation.reserveeJusquAt,
          prisAt,
          tenuAt,
          modeReservation: mode === "reservation",
          // E9b : la levée ne vaut que pour la visio réservée par Calendly et rattachée à la demande.
          fenetrePage: await lireFenetrePageDuRendezVous(
            p.id,
            e.rendezVousCle,
            tx as unknown as DbFenetre,
          ),
          // Présentation née d'un contact `appel_v4` déclaré à temps : la prise compte dès la réception de la demande.
          receptionDemandeAppel: await lireReceptionAppel(p.id, tx as unknown as DbReceptionAppel),
          maintenant,
        });
        if (!recevable.ok) throw new Refus(MESSAGES_MOTIF[recevable.motif]);

        // « Premier rendez-vous tenu » : un rendez-vous plus ancien, réellement tenu, proposé pour
        // la même présentation passe avant (valider le plus tardif repousserait le départ des
        // 6 mois). Les propositions écartées, ou dont le rendez-vous n'a pas eu lieu, ne comptent pas.
        const proposees = await tx.propositionRendezVousPresentation.findMany({
          where: {
            presentationId: p.id,
            ecarteeAt: null,
            ...(e.rendezVousCle ? { rendezVousCle: { not: e.rendezVousCle } } : {}),
          },
          select: { rendezVousCle: true, prisAt: true },
        });
        for (const autre of proposees) {
          if (mode === "reservation") {
            // La PREMIÈRE réservation (date de prise) valide, quel qu'ait été le sort du rendez-vous.
            if (dateValide(autre.prisAt) && autre.prisAt.getTime() < prisAt.getTime())
              throw new Refus(MESSAGE_PREMIER_RDV_RESERVATION);
            continue;
          }
          const src = await lireSourceRendezVous(tx, autre.rendezVousCle);
          if (!src?.tenuAt || rendezVousNonTenu(src)) continue;
          if (
            src.tenuAt.getTime() <= maintenant.getTime() &&
            src.tenuAt.getTime() < tenuAt.getTime()
          )
            throw new Refus(MESSAGE_PREMIER_RDV);
        }

        // E1 : une réservation terminée sans validation occupe encore l'entreprise 30 jours.
        const enGrace = await lireIdsEnGrace(maintenant, tx);
        const occupantes: Prisma.PresentationEntrepriseWhereInput[] = [
          { statut: { in: ["reservee", "confirmee"] } },
          { statut: "terminee", id: { in: enGrace } },
        ];

        // Rattrapage : AUCUNE autre déclaration de la même entreprise ne doit l'occuper aujourd'hui.
        // Sinon on ne tranche pas ici : Williams est alerté (hors transaction, ci-dessous).
        if (rattrapage && (await rattrapageEnConflit(tx, p, maintenant)))
          throw new Refus(MESSAGE_CONFLIT_RATTRAPAGE, true);

        // Art. 3.5 : une déclaration reçue pendant une prise en charge de la Société est postérieure ;
        // elle ne peut être que conservée en attente, jamais validée contre la Société. Évalué à la
        // date de réception : c'est l'antériorité qui compte, pas l'état du jour.
        const perim = (await lireEtablissements([p.id], tx)).get(p.id)!;
        // E9b : ce que la Société a enregistré après la transmission de la demande n'est pas opposable.
        const fenetreDemande = await lireFenetrePage(p.id, tx as unknown as DbFenetre);
        if (
          await priseEnChargeSocieteOccupe(
            { siren: p.siren, siret: perim.siret, entreprise: perim.entreprise },
            p.recueAt,
            tx as unknown as DbSociete,
            optionsFenetre(fenetreDemande, p.recueAt),
          )
        )
          throw new Refus(MESSAGE_SOCIETE_PREMIERE);

        // Jamais deux apporteurs : aucune autre déclaration du même périmètre ne doit occuper
        // l'entreprise (une plus ancienne qui court encore, ou une déjà validée).
        const autres = await tx.presentationEntreprise.findMany({
          where: {
            siren: p.siren,
            id: { not: p.id },
            apporteurId: { not: p.apporteurId },
            OR: occupantes,
          },
          select: { id: true, statut: true, recueAt: true, protegeeJusquAt: true },
        });
        if (autres.length > 0) {
          const ids = [p.id, ...autres.map((a) => a.id)];
          const [etabs, lignes, propositionsAutres] = await Promise.all([
            lireEtablissements(ids, tx),
            tx.presentationReservation.findMany({
              where: { presentationId: { in: autres.map((a) => a.id) } },
              select: {
                presentationId: true,
                reserveeJusquAt: true,
                echueAt: true,
                rendezVousPrisAt: true,
                valideeAt: true,
              },
            }),
            // Un rendez-vous PRIS pendant la réservation d'une déclaration plus ancienne, pas
            // encore tenu, la retient au-delà du terme : il n'est écrit nulle part ailleurs que
            // dans ses propositions (`rendezVousPrisAt` ne l'est qu'à la validation).
            tx.propositionRendezVousPresentation.findMany({
              where: {
                presentationId: { in: autres.map((a) => a.id) },
                ecarteeAt: null,
              },
              select: { presentationId: true, rendezVousCle: true, prisAt: true },
            }),
          ]);
          const reservees = new Map(lignes.map((l) => [l.presentationId, l]));
          const prisEnAttente = new Map<string, Date>();
          const parId = new Map(autres.map((a) => [a.id, a]));
          // Présentations dont AU MOINS UNE proposition annulée a été prise dans la fenêtre de
          // réservation (un ensemble : l'ordre de lecture ne change rien).
          const annuleesDansFenetre = new Set<string>();
          for (const pa of propositionsAutres) {
            const src = await lireSourceRendezVous(tx, pa.rendezVousCle);
            const pris = pa.prisAt; // jamais la date de la source
            if (src && rendezVousNonTenu(src)) {
              const a = parId.get(pa.presentationId);
              const r = reservees.get(pa.presentationId);
              if (
                a &&
                r &&
                pris.getTime() >= a.recueAt.getTime() &&
                pris.getTime() <= r.reserveeJusquAt.getTime()
              )
                annuleesDansFenetre.add(pa.presentationId);
              continue;
            }
            // Source introuvable : comme une date illisible, la proposition continue de retenir.
            const deja = prisEnAttente.get(pa.presentationId);
            if (!deja || pris.getTime() < deja.getTime())
              prisEnAttente.set(pa.presentationId, pris);
          }
          const miennePerimetre = etabs.get(p.id)!;
          const bloquant = autres.some((a) => {
            if (!memePerimetre(miennePerimetre, etabs.get(a.id)!)) return false;
            // Une déclaration plus récente et encore en attente ne bloque pas : la plus ancienne
            // passe en premier (art. 3.5). Une déjà validée, elle, bloque toujours.
            if (a.statut === "reservee" && a.recueAt.getTime() >= p.recueAt.getTime()) return false;
            const r = reservees.get(a.id);
            return presentationOccupe(
              { statut: a.statut, protegeeJusquAt: a.protegeeJusquAt },
              maintenant,
              versReservationProvisoire(
                a.recueAt,
                r
                  ? {
                      ...r,
                      rendezVousPrisAt: r.rendezVousPrisAt ?? prisEnAttente.get(a.id) ?? null,
                    }
                  : null,
              ),
            );
          });
          if (bloquant) throw new Refus(MESSAGE_AUTRE_APPORTEUR);
          // Plus ancienne, encore « réservée », même périmètre, avec un rendez-vous PRIS dans sa
          // fenêtre puis annulé : elle attend la décision du dirigeant (réputé tenu, ou écarté).
          const anciennesAnnulees = autres.filter(
            (a) =>
              a.statut === "reservee" &&
              annuleesDansFenetre.has(a.id) &&
              a.recueAt.getTime() < p.recueAt.getTime() &&
              memePerimetre(miennePerimetre, etabs.get(a.id)!),
          );
          if (anciennesAnnulees.length > 0)
            throw new Refus(messageAncienRdvAnnule(anciennesAnnulees.map((a) => a.recueAt)));
          // Plus ancienne, encore « réservée », même périmètre : la déclaration en cours (p) est
          // saisie dans les 30 jours qui suivent son terme, fenêtre où personne d'autre ne peut
          // déclarer l'entreprise : l'ancienne passe en premier. Écarter une proposition ne lève
          // que la retenue liée à CE rendez-vous, jamais ces 30 jours (art. 3.2 / 3.5).
          const anciennesEnGrace = autres.filter((a) => {
            if (a.statut !== "reservee" || a.recueAt.getTime() >= p.recueAt.getTime()) return false;
            if (!memePerimetre(miennePerimetre, etabs.get(a.id)!)) return false;
            const r = reservees.get(a.id);
            if (!r || r.valideeAt) return false;
            // Fin du 30e jour (heure de Paris) après le terme : le terme est le dernier instant du
            // 60e jour ; le jour suivant est le jour 1 des 30 jours.
            const finGrace = finDuNiemeJourParis(
              new Date(r.reserveeJusquAt.getTime() + 1),
              JOURS_APRES_RESERVATION,
            );
            return p.recueAt.getTime() <= finGrace.getTime();
          });
          if (anciennesEnGrace.length > 0)
            throw new Refus(messageAncienneEnGrace(anciennesEnGrace.map((a) => a.recueAt)));
          // Une déclaration plus récente et encore en attente ne bloque pas, mais elle attend :
          // on le dit, et on n'écrit à personne (aucun e-mail ne part seul).
          for (const a of autres)
            if (
              a.statut === "reservee" &&
              a.recueAt.getTime() >= p.recueAt.getTime() &&
              memePerimetre(miennePerimetre, etabs.get(a.id)!)
            )
              avertissements.push(
                `Une déclaration plus récente de cette entreprise, par un autre apporteur (saisie le ${heureConsole(a.recueAt)}), reste en attente : répondez-lui à la main (aucun e-mail ne part seul).`,
              );
        }

        // Proposition retenue : écrite DANS la transaction, sous condition. Écarter et valider la
        // même proposition ne réussissent jamais toutes les deux.
        if (e.rendezVousCle) {
          const retenue = await tx.propositionRendezVousPresentation.updateMany({
            where: { id: e.propositionId, presentationId: p.id, ecarteeAt: null, retenueAt: null },
            data: { retenueAt: maintenant },
          });
          if (retenue.count !== 1) throw new Refus("Cette proposition a déjà été traitée.");
        }

        // 🔑 Écritures CONDITIONNELLES : la première prend la réservation (`valideeAt` vide) ;
        // un double clic, ou un second onglet, n'en passe jamais deux.
        const validation = {
          rendezVousPrisAt: prisAt,
          rendezVousAt: tenuAt,
          rendezVousCle: e.rendezVousCle,
          validationMotif: e.motif?.trim().slice(0, 200) || null,
          validationSource: e.source,
          valideeAt: maintenant,
          valideeParId: e.acteurId,
        };
        if (ligne) {
          const prise = await tx.presentationReservation.updateMany({
            where: { presentationId: p.id, valideeAt: null },
            data: validation,
          });
          if (prise.count !== 1) throw new Refus(MESSAGE_DEJA_VALIDEE);
        } else {
          // Clé primaire : une ligne née entre-temps fait échouer la transaction entière (P2002).
          await tx.presentationReservation.create({
            data: {
              presentationId: p.id,
              regle: REGLE_RESERVATION,
              reserveeJusquAt: reservation.reserveeJusquAt,
              ...validation,
            },
          });
        }
        const confirmee = await tx.presentationEntreprise.updateMany({
          where: { id: p.id, statut: { in: ["reservee", "terminee"] }, confirmeeAt: null },
          data: {
            statut: "confirmee",
            confirmeeAt: debutProtection,
            confirmationTacite: false,
            protegeeJusquAt: finDeProtectionRendezVous(debutProtection),
          },
        });
        if (confirmee.count !== 1) throw new Refus(MESSAGE_DEJA_VALIDEE);
        await tx.activityLog.create({
          data: {
            // `activity_logs.admin_user_id` est un UUID : un acteur système (« systeme:… ») n'y
            // entre pas ; sa trace reste dans `valideeParId` et `changes.acteurId`.
            adminUserId: UUID_ADMIN.test(e.acteurId) ? e.acteurId : null,
            action: "presentation.validee_par_rendez_vous",
            targetType: "presentation_entreprise",
            targetId: p.id,
            changes: {
              statut: "confirmee",
              source: e.source,
              rendezVousCle: e.rendezVousCle,
              canal: e.canal ?? null,
              acteurId: e.acteurId,
              prisAt: prisAt.toISOString(),
              prisAtSaisi,
              tenuAt: tenuAt.toISOString(),
              mode,
              apporteurRetire: retire,
              ...(ligne ? {} : { ligneCreee: true }),
              rattrapage,
            },
          },
        });
      },
      { isolationLevel: "Serializable", timeout: 15_000 },
    );
  } catch (err) {
    if (err instanceof Refus) {
      if (err.conflit) await alerterConflitRattrapage(e.presentationId, maintenant);
      return { ok: false, message: err.refus };
    }
    const code = (err as { code?: unknown } | null)?.code;
    if (code === "P2002" && rendezVousDejaUtilise(err))
      return { ok: false, message: MESSAGE_RDV_DEJA_UTILISE };
    if (code === "P2034" || (code === "P2002" && exceptionPossible))
      return { ok: false, message: MESSAGE_CONCURRENCE };
    throw err;
  }

  // Apporteur RETIRÉ : l'annonce d'attribution n'est pas un e-mail « argent » : `envoyer` la
  // refuserait (« fiche-retiree »). On ne la tente pas et on le dit.
  const depuis = mode === "reservation" ? "de la réservation du rendez-vous" : "du rendez-vous";
  if (retire)
    return {
      ok: true,
      message: `Entreprise validée : protection de 6 mois à compter ${depuis}. Cet apporteur est retiré du réseau : l'annonce d'attribution ne lui est pas envoyée (seuls les e-mails liés à l'argent lui parviennent).`,
      avertissements,
    };
  // Une seule annonce : `annoncerAttribution` se garde par `jobId` (aucun envoi si déjà parti).
  const annonce = await annoncerAttribution(e.presentationId, "confirmee");
  return {
    ok: true,
    message: annonce
      ? `Entreprise validée : protection de 6 mois à compter ${depuis} ; l'apporteur est prévenu.`
      : `Entreprise validée : protection de 6 mois à compter ${depuis}. L'annonce à l'apporteur n'est pas partie (déjà envoyée, ou à refaire à la main).`,
    avertissements,
  };
}

/**
 * Écarte une proposition du rapprochement. NE SUPPRIME JAMAIS : la ligne reste, datée, signée et
 * motivée, et le rapprochement ne la recrée pas. Écriture conditionnelle : un second clic ne
 * change rien. Le motif est obligatoire : il est journalisé dans la transaction puis transmis à
 * l'apporteur (l'e-mail est enfilé après la transaction, jamais dedans).
 */
export async function ecarterProposition(
  id: string,
  acteurId: string,
  motif: string,
  maintenant: Date = new Date(),
): Promise<{ ok: true } | { ok: false; message: string }> {
  const motifNettoye = motif.trim().slice(0, 200);
  if (!motifNettoye)
    return { ok: false, message: "Indiquez le motif de l'écartement (en quelques mots)." };
  let presentationId: string | null = null;
  try {
    // Valider et écarter écrivent la MÊME ligne sous condition (`ecarteeAt`/`retenueAt` vides),
    // chacune dans une transaction Serializable : l'une des deux échoue (count 0 ou P2034).
    const r = await prisma.$transaction(
      async (tx) => {
        // La proposition porte la présentation concernée : relue ici pour prévenir l'apporteur.
        const proposition = await tx.propositionRendezVousPresentation.findUnique({
          where: { id },
          select: { presentationId: true },
        });
        if (proposition) presentationId = proposition.presentationId;
        const ecartee = await tx.propositionRendezVousPresentation.updateMany({
          where: { id, ecarteeAt: null, retenueAt: null },
          data: { ecarteeAt: maintenant, ecarteeParId: acteurId, ecarteeMotif: motifNettoye },
        });
        // Trace du geste et du motif (jamais de donnée personnelle de l'apporteur).
        if (ecartee.count === 1)
          await tx.activityLog.create({
            data: {
              adminUserId: acteurId,
              action: "presentation.proposition_ecartee",
              targetType: "proposition_rendez_vous_presentation",
              targetId: id,
              changes: { ecarteeAt: maintenant.toISOString(), motif: motifNettoye },
            },
          });
        return ecartee;
      },
      { isolationLevel: "Serializable", timeout: 15_000 },
    );
    if (r.count !== 1) return { ok: false, message: "Cette proposition a déjà été traitée." };
    // Hors transaction : l'e-mail à l'apporteur est enfilé après l'écartement acté.
    if (presentationId) {
      const notifie = await annoncerPropositionEcarte(presentationId, motifNettoye, id);
      if (notifie)
        await prisma.propositionRendezVousPresentation.updateMany({
          where: { id },
          data: { ecarteeNotifieeAt: maintenant },
        });
    }
    return { ok: true };
  } catch (err) {
    if (tableAbsente(err)) return { ok: false, message: "Proposition introuvable." };
    if ((err as { code?: unknown } | null)?.code === "P2034")
      return { ok: false, message: MESSAGE_CONCURRENCE };
    throw err;
  }
}
