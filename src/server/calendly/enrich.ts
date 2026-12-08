// Enrichissement d'un `CalendlyEvent` depuis l'API Calendly v2 (ADR 0036).
//
// Sépare volontairement l'accès réseau (`./api`) de l'écriture en base (ici),
// pour que la logique d'application soit testable sans stub HTTP.
//
// Deux appelants :
//   1. `POST /api/calendly/client-event` — juste après la capture postMessage.
//   2. `enrichCalendlyEventAction` — bouton admin (rattrapage d'une ligne
//      ancienne, ou re-synchro après annulation côté Calendly).
//
// Règle d'écriture, en deux moitiés :
//
//   • l'admin est propriétaire du QUI — nom, email, téléphone, lieu, notes. Un
//     enrichissement tardif ne doit jamais effacer ce qui a été recopié à la
//     main depuis Gmail : ces champs ne sont écrits que s'ils sont vides.
//   • Calendly est propriétaire du QUAND — horaire et statut. Garder une
//     ancienne heure après un déplacement d'invité produirait une fiche qui
//     ment, ce qui est pire que pas de fiche du tout pour un agenda.
//
// Seul le statut terminal posé après coup est protégé : il décrit ce qui s'est
// passé pendant l'appel, et l'humain qui l'a saisi a vu l'appel.
//
// ── L'ISSUE DU RDV VA AUSSI AU CRM (2026-08-18) ───────────────────────────────
//
// Ce module détectait déjà les annulations tout seul, mais il ne le disait qu'à
// Telegram : il n'importait pas `@/server/crm-sync`. L'automatisation existait
// donc pour l'AFFICHAGE et pas pour la SYNCHRO — le CRM n'apprenait une
// annulation que si quelqu'un repassait le statut à la main dans la console,
// alors que la PRISE de rendez-vous, elle, part toute seule depuis `discover.ts`.
// C'était une asymétrie, pas une décision.
//
// Deux statuts partent d'ici, et deux seulement :
//   · `canceled` — l'invité (ou l'hôte) a annulé côté Calendly ;
//   · `no_show`  — l'hôte a coché « Mark as no-show ». Contrairement à ce qu'on
//     a longtemps écrit ici, l'API le sait : l'invitee porte `no_show`.
//
// `completed` reste MANUEL, et ce n'est pas un oubli : rien dans l'API ne dit
// qu'un rendez-vous a été honoré. Une règle temporelle (« l'heure de fin est
// passée depuis N heures ⇒ honoré ») affirmerait au CRM un fait commercial que
// personne n'a constaté — et un rendez-vous passé n'a pas forcément eu lieu.

import {
  erreurRapprochement,
  proposerPourRendezVous,
} from "@/features/apporteurs-reseau/rapprochement-rendez-vous";
import { capturerException } from "@/lib/observability/sentry-capture";
import { prisma } from "@/lib/prisma";
import { notifierSelonMode, type OptionsNotifier } from "@/server/notifications/mode-envoi";
import { categorieAlerteCalendly } from "@/server/calendly/categorie-alerte";
import { syncCalendlyEventToCrm } from "@/server/crm-sync";
import { fetchCalendlyInvitee, isCalendlyApiConfigured } from "./api";
import { annulerRendezVous } from "./annulation";
import { dateDeReservation, reservationBloquee } from "./emails-bloques";
import { rattacherEchangeApporteur } from "./rattachement-apporteur";
import { rattacherVisioDemandePage } from "./rattachement-demande-page";
import { rattacherEchangeFormateur } from "./rattachement-formateur";
import { estEchangeFormateur } from "./echange-formateur";
import { lireEtatsEntree } from "@/server/qualiopi/formateurs-independants/etats-entree";
import { creerFicheDepuisRendezVous } from "./fiche-rendez-vous-apporteur";
import { attributionDeLaFiche, estFicheVideo, recopieAttribution } from "./attribution-origine";
import { estRendezVousApporteur } from "./appel-apporteur";
import { emettreEvenementPlausible } from "@/lib/analytics/plausible-serveur";
import { majMessageVsl } from "@/features/commercial-application/lead-vsl-details";
import { VSL_MERCI_PATH } from "@/lib/commercial-application/vsl-apporteur";
import { envoyerScheduleApporteur } from "@/server/meta/schedule-apporteur";
import { annulerRelancesLeadApporteur } from "@/features/commercial-application/relances-lead-apporteur";
import {
  besoinDesReponses,
  reponsesDesQuestions,
  classerRendezVous,
  estColonneTypeRendezVousAbsente,
  eventTypeUriDuBrut,
  sansColonnesTypeRendezVous,
  uriDeTypeValide,
  utmDuTracking,
  type TypeRendezVous,
} from "./type-rendez-vous";

/** Colonnes lues à chaque enrichissement, hors celles du lot « Types de rendez-vous ». */
const SELECT_LIGNE = {
  id: true,
  eventUri: true,
  inviteeUri: true,
  inviteeName: true,
  inviteeEmail: true,
  inviteePhone: true,
  startTime: true,
  endTime: true,
  location: true,
  status: true,
  eventTypeName: true,
  eventTypeSlug: true,
  cancelUrl: true,
  rescheduleUrl: true,
  rawPayload: true,
  utmSource: true,
  utmMedium: true,
  utmCampaign: true,
  // Lus pour le rattachement automatique d'un échange apporteur : on ne
  // rattache qu'une ligne qui ne l'est à rien (cf. rattachement-apporteur).
  linkedSubmissionId: true,
  linkedJobApplicationId: true,
  // Fenêtre de recherche de la demande écrite à laquelle rattacher la visio (E8b).
  capturedAt: true,
  notes: true,
} as const;

/**
 * Colonnes ajoutées par le lot « Types de rendez-vous » (2026-10-04). Lues À
 * PART : pendant la fenêtre app/worker, elles n'existent pas encore en base, et
 * leur absence ne doit pas empêcher l'enrichissement du reste.
 */
const SELECT_TYPE_RDV = {
  typeRendezVous: true,
  eventTypeUri: true,
  utmContent: true,
  utmTerm: true,
} as const;

export type EnrichOutcome =
  | {
      ok: true;
      updatedFields: string[];
      /**
       * Réponses libres du formulaire Calendly, NON persistées (la colonne
       * `notes` appartient à l'admin) — transmises à l'appelant pour la
       * notification de création uniquement.
       */
      answersText: string | null;
      /**
       * Vrai quand la réservation est BLOQUÉE (adresse interdite ET réservation postérieure
       * à l'interdiction), que l'annulation ait réussi ou non. L'appelant n'émet alors ni
       * CRM « booked » ni alerte de réservation.
       */
      bloque?: true;
    }
  | { ok: false; reason: string };

/**
 * État Calendly → enum `CalendlyEventStatus`.
 *
 * `noShow` l'emporte sur l'annulation : quand les deux sont vrais, c'est que
 * l'hôte a annulé le créneau APRÈS avoir constaté l'absence. Garder « annulé »
 * dans ce cas effacerait l'information la plus utile des deux.
 */
function mapCalendlyStatus(
  raw: string | null,
  noShow: boolean,
): "scheduled" | "canceled" | "no_show" | null {
  if (noShow) return "no_show";
  if (raw === "canceled") return "canceled";
  if (raw === "active") return "scheduled";
  return null;
}

interface OptionsEnrich extends OptionsNotifier {
  /** L'annulation vient d'être faite par la page `/appel/annuler` (lien de la personne). */
  readonly annuleDepuisLeSite?: boolean;
}

/**
 * Enrichit une ligne `calendly_events` à partir de ses URI stockées.
 *
 * Ne throw jamais : toute erreur remonte en `{ ok: false, reason }`. Le
 * contexte d'appel principal est un beacon navigateur — l'échec de
 * l'enrichissement ne doit jamais faire échouer la capture elle-même.
 */
export async function enrichCalendlyEvent(
  eventId: string,
  options: OptionsEnrich = {},
): Promise<EnrichOutcome> {
  if (!isCalendlyApiConfigured()) return { ok: false, reason: "not_configured" };

  let row: {
    id: string;
    eventUri: string | null;
    inviteeUri: string | null;
    inviteeName: string | null;
    inviteeEmail: string | null;
    inviteePhone: string | null;
    startTime: Date | null;
    endTime: Date | null;
    location: string | null;
    status: string;
    eventTypeName: string;
    eventTypeSlug: string;
    cancelUrl: string | null;
    rescheduleUrl: string | null;
    rawPayload: unknown;
    utmSource: string | null;
    utmMedium: string | null;
    utmCampaign: string | null;
    linkedSubmissionId: string | null;
    linkedJobApplicationId: string | null;
    capturedAt: Date;
    notes: string | null;
    // La colonne admet `formateur` (schéma n° 1 formateurs freelance), que le
    // classement ne produit pas encore : seule la comparaison ci-dessous la lit.
    typeRendezVous: TypeRendezVous | "formateur" | null;
    eventTypeUri: string | null;
    utmContent: string | null;
    utmTerm: string | null;
  } | null;
  // Vrai pendant la fenêtre app/worker : la migration du lot « Types de
  // rendez-vous » n'est pas passée, on n'écrit donc pas ses colonnes.
  let colonnesTypeAbsentes = false;
  try {
    try {
      row = await prisma.calendlyEvent.findUnique({
        where: { id: eventId },
        select: { ...SELECT_LIGNE, ...SELECT_TYPE_RDV },
      });
    } catch (e) {
      if (!estColonneTypeRendezVousAbsente(e)) throw e;
      colonnesTypeAbsentes = true;
      const sansType = await prisma.calendlyEvent.findUnique({
        where: { id: eventId },
        select: SELECT_LIGNE,
      });
      row = sansType
        ? { ...sansType, typeRendezVous: null, eventTypeUri: null, utmContent: null, utmTerm: null }
        : null;
    }
  } catch (e) {
    capturerException(e);
    return { ok: false, reason: "db_read_failed" };
  }
  // Distinct de `not_found` (qui signifie « Calendly ne connaît plus l'event ») :
  // ici c'est notre propre ligne qui manque.
  if (!row) return { ok: false, reason: "not_found_local" };
  if (!row.inviteeUri) return { ok: false, reason: "no_invitee_uri" };

  const res = await fetchCalendlyInvitee(row.inviteeUri, row.eventUri);
  if (!res.ok) return { ok: false, reason: res.reason };

  const d = res.data;
  const data: Record<string, unknown> = {};
  const updatedFields: string[] = [];
  const setIfEmpty = <T>(field: string, current: T | null, incoming: T | null): void => {
    if (current == null && incoming != null) {
      data[field] = incoming;
      updatedFields.push(field);
    }
  };

  setIfEmpty("inviteeName", row.inviteeName, d.inviteeName);
  setIfEmpty("inviteeEmail", row.inviteeEmail, d.inviteeEmail);
  setIfEmpty("inviteePhone", row.inviteePhone, d.inviteePhone);
  setIfEmpty("location", row.location, d.location);
  setIfEmpty("cancelUrl", row.cancelUrl, d.cancelUrl);
  setIfEmpty("rescheduleUrl", row.rescheduleUrl, d.rescheduleUrl);
  if (d.timezone) {
    data["timezone"] = d.timezone;
    updatedFields.push("timezone");
  }

  // Le nom lisible de l'event-type remplace le slug technique tant que
  // personne ne l'a renommé à la main (à la capture on n'a que le slug).
  if (d.eventTypeName && row.eventTypeName === row.eventTypeSlug) {
    data["eventTypeName"] = d.eventTypeName;
    updatedFields.push("eventTypeName");
  }

  // ── Champs dont Calendly est propriétaire ────────────────────────────────
  //
  // L'HORAIRE et le STATUT échappent à la règle « ne jamais écraser une saisie
  // humaine », et c'est délibéré : Calendly est le système de référence du
  // *quand*. Si un invité déplace son créneau depuis le mail Calendly, garder
  // l'ancienne heure sous prétexte qu'un humain l'avait recopiée produirait une
  // fiche qui ment — le pire résultat possible pour un agenda. L'admin reste
  // propriétaire du *qui* (nom, email, téléphone), que l'API ne fait que
  // compléter quand c'est vide.
  //
  // Ces deux transitions sont aussi les seules occasions de savoir qu'un RDV a
  // bougé : sans webhook (Calendly Free), rien d'autre ne le signale.
  const rescheduled =
    d.startTime != null &&
    row.startTime != null &&
    d.startTime.getTime() !== row.startTime.getTime();
  if (d.startTime != null && d.startTime.getTime() !== (row.startTime?.getTime() ?? NaN)) {
    data["startTime"] = d.startTime;
    updatedFields.push("startTime");
  }
  if (d.endTime != null && d.endTime.getTime() !== (row.endTime?.getTime() ?? NaN)) {
    data["endTime"] = d.endTime;
    updatedFields.push("endTime");
  }

  // On ne rétrograde jamais un statut posé manuellement en fin de parcours
  // (`completed` / `no_show`) : il décrit ce qui s'est réellement passé pendant
  // l'appel, ce que l'API ne peut pas savoir.
  const mapped = mapCalendlyStatus(d.calendlyStatus, d.noShow);
  const terminal = row.status === "completed" || row.status === "no_show";
  const canceled = mapped === "canceled" && row.status !== "canceled" && !terminal;
  const noShow = mapped === "no_show" && !terminal;
  if (mapped && mapped !== row.status && !terminal) {
    data["status"] = mapped;
    updatedFields.push("status");
  }

  // ── Adresse interdite de réservation : annulation automatique ─────────────
  //
  // Une personne interdite peut réserver DIRECTEMENT sur calendly.com, sans passer par
  // le formulaire du site. Seule l'adresse CONFIRMÉE par l'API décide (jamais la colonne,
  // que la route publique peut avoir remplie), et seulement pour une réservation faite
  // APRÈS la date d'interdiction (`invitee.created_at`, à défaut la capture).
  //
  // `bloque` (adresse interdite ET réservation postérieure) est distinct de `annule`
  // (l'annulation a réussi) : une réservation bloquée ne sort JAMAIS vers le CRM, les
  // rattachements, Meta ni Plausible, que l'annulation ait réussi ou non. Échec ou silence
  // de l'annulation : la ligne reste « scheduled », la passe suivante (refresh.ts) réessaie.
  // Aucun motif : l'API le refuse par ce chemin. Aucun e-mail n'est envoyé.
  const reserveLe = dateDeReservation(d.raw?.invitee?.["created_at"], row.capturedAt);
  const bloque = await reservationBloquee({ email: d.inviteeEmail, reserveLe });
  let annule = false;
  if (
    bloque &&
    row.status === "scheduled" &&
    d.calendlyStatus === "active" &&
    !d.noShow &&
    row.eventUri
  ) {
    try {
      const annulation = await annulerRendezVous(row.eventUri);
      if (annulation.ok) {
        annule = true;
        data["status"] = "canceled";
        if (!updatedFields.includes("status")) updatedFields.push("status");
        const mention = "Annulé automatiquement : adresse interdite de réservation";
        data["notes"] = row.notes ? `${row.notes}\n${mention}` : mention;
        updatedFields.push("notes");
      } else {
        // Alerte dédupliquée par ligne, SANS l'adresse.
        try {
          await notifierSelonMode(
            {
              category: "MONITORING_ALERT",
              payload: {
                kind: "calendly_annulation_interdite_echec",
                details: { eventId, raison: annulation.raison },
              },
              dedupKey: `cal-interdit-echec-${eventId}`,
              dedupTtlSec: 86_400,
            },
            options.notifier,
            "calendly-enrich",
          );
        } catch (e) {
          capturerException(e);
        }
      }
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-annulation-interdite" } });
    }
  }

  // ── La charge brute, remontee a chaque passage ───────────────────────────
  //
  // 🔴 ELLE N'ETAIT ECRITE QU'A LA CAPTURE. Le statut, les horaires et le
  // telephone se rafraichissaient ici pendant qu'elle vieillissait sur place :
  // le 2026-08-27, une fiche affichait « Annule » au-dessus d'un JSON qui disait
  // encore `"status": "active"`. Le statut avait raison — verifie sur trois
  // sources, dont l'agenda Google ou l'evenement avait bel et bien disparu —
  // mais l'ecran donnait a lire deux verites d'ages differents sans les dater.
  //
  // ⚠️ ON PRESERVE LES CLES PRIVEES, prefixees `_`. `rawPayload._ipHash` est
  // interroge par `api/calendly/client-event` (`path: ["_ipHash"]`) pour
  // reconnaitre un renvoi du meme visiteur. L'ecraser ne casserait RIEN de
  // visible : la requete ne trouverait simplement plus rien, et le garde-fou
  // anti-abus s'eteindrait en silence. C'est exactement le genre de panne qu'on
  // ne decouvre qu'apres.
  const ancienBrut =
    typeof row.rawPayload === "object" && row.rawPayload !== null
      ? (row.rawPayload as Record<string, unknown>)
      : {};
  const clesPrivees = Object.fromEntries(
    Object.entries(ancienBrut).filter(([cle]) => cle.startsWith("_")),
  );
  // ⚠️ ON N'ECRIT QUE SI ON A REELLEMENT QUELQUE CHOSE. Remplacer une charge
  // brute existante par un objet vide detruirait la seule trace exploitable d'un
  // cas litigieux — et cette fonction promet, en tete de fichier, de ne jamais
  // lever : lire `d.raw.invitee` sans garde suffirait a violer ce contrat le
  // jour ou un appelant rendrait la forme courte.
  const brutFrais = d.raw;

  // ── Le type du rendez-vous et sa provenance (2026-10-04) ─────────────────
  //
  // Reclassé à CHAQUE passage : l'URI du type n'est souvent connue qu'ici (la
  // capture par l'iframe n'en porte aucune), et c'est elle qui fait foi — un
  // type renommé dans Calendly garde son URI. Hors de `updatedFields`, comme la
  // charge brute : ce sont des métadonnées, pas un changement de la fiche.
  const eventTypeUriFrais =
    uriDeTypeValide(brutFrais?.event?.["event_type"]) ??
    row.eventTypeUri ??
    eventTypeUriDuBrut(row.rawPayload);
  const typeRendezVous = await classerRendezVous({
    eventTypeUri: eventTypeUriFrais,
    eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
  });
  let callBookedAEmettre = false;
  let scheduleMetaAEmettre = false;
  const besoin = besoinDesReponses(brutFrais?.invitee?.["questions_and_answers"]);
  const reponses = reponsesDesQuestions(brutFrais?.invitee?.["questions_and_answers"]);
  const utm = utmDuTracking(brutFrais?.invitee);
  if (!colonnesTypeAbsentes) {
    if (eventTypeUriFrais && eventTypeUriFrais !== row.eventTypeUri) {
      data["eventTypeUri"] = eventTypeUriFrais;
    }
    if (typeRendezVous !== row.typeRendezVous) data["typeRendezVous"] = typeRendezVous;
    if (row.utmContent == null && utm.utmContent) data["utmContent"] = utm.utmContent;
    if (row.utmTerm == null && utm.utmTerm) data["utmTerm"] = utm.utmTerm;
  }
  // Les UTM de l'iframe priment : on ne complète que ce qui est vide.
  if (row.utmSource == null && utm.utmSource) data["utmSource"] = utm.utmSource;
  if (row.utmMedium == null && utm.utmMedium) data["utmMedium"] = utm.utmMedium;
  if (row.utmCampaign == null && utm.utmCampaign) data["utmCampaign"] = utm.utmCampaign;

  if (
    brutFrais &&
    (Object.keys(brutFrais.invitee).length > 0 || Object.keys(brutFrais.event).length > 0)
  ) {
    data["rawPayload"] = {
      ...clesPrivees,
      invitee: brutFrais.invitee,
      event: brutFrais.event,
      _refreshedAt: new Date().toISOString(),
    } as never;
    // ── `Call Booked` côté SERVEUR (lot 4 du tunnel vidéo, 2026-10-05) ───────
    // Une réservation faite depuis le lien de l'e-mail (B1, invitation) n'est
    // vue par AUCUN script du site : seul l'enrichissement la connaît de façon
    // sûre. UNE fois par réservation — le marqueur `_callBookedServeur` vit dans
    // les clés privées (préfixe `_`, préservées à chaque passage) — et JAMAIS
    // pour une réservation que le NAVIGATEUR a déjà comptée : une ligne créée
    // par la capture de l'iframe porte `_ipHash`, et l'événement navigateur
    // `Call Booked` la couvre (sans cela Plausible compterait deux fois).
    // Émis APRÈS l'écriture réussie : un échec d'écriture ne marque rien.
    const echangeApporteurActif =
      !bloque &&
      d.calendlyStatus === "active" &&
      !d.noShow &&
      estRendezVousApporteur({
        eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
        typeRendezVous,
      });
    if (
      echangeApporteurActif &&
      ancienBrut["_ipHash"] === undefined &&
      ancienBrut["_callBookedServeur"] === undefined
    ) {
      (data["rawPayload"] as Record<string, unknown>)["_callBookedServeur"] =
        new Date().toISOString();
      callBookedAEmettre = true;
    }
    // ── `Schedule` vers Meta (lot 5, 2026-10-05) ─────────────────────────────
    // Même mécanique, même raison : l'enrichissement est le seul endroit qui
    // connaisse la réservation de façon sûre. UNE tentative par réservation
    // (marqueur `_scheduleMeta`, clé privée préservée) — et, à la différence de
    // Plausible, AUSSI pour une réservation que le navigateur a tirée : Meta
    // dédoublonne sur `event_id` (`schedule:<id de la réservation>`), et le tir
    // navigateur se perd (bloqueurs, onglet fermé). Le consentement, lui, est lu
    // sur la fiche (`envoyerScheduleApporteur`) : sans accord tracé, rien ne part.
    if (echangeApporteurActif && ancienBrut["_scheduleMeta"] === undefined) {
      (data["rawPayload"] as Record<string, unknown>)["_scheduleMeta"] = new Date().toISOString();
      scheduleMetaAEmettre = true;
    }
    // ⚠️ VOLONTAIREMENT ABSENT de `updatedFields`. Ce tableau annonce ce qui a
    // CHANGE pour la fiche — il alimente le journal et l'alerte. La charge brute
    // change a chaque passage, ne serait-ce que par son horodatage : l'y inscrire
    // ferait passer toute fiche pour modifiee a chaque sondage, et noierait les
    // vrais changements (un deplacement, une annulation) sous du bruit.
  }

  try {
    const ecriture = { ...data, enrichedAt: new Date() };
    // `select` ÉTROIT : sans lui, Prisma relit toutes les colonnes, y compris
    // celles qu'une migration pas encore passée n'a pas posées.
    try {
      await prisma.calendlyEvent.update({
        where: { id: eventId },
        data: ecriture,
        select: { id: true },
      });
    } catch (e) {
      if (!estColonneTypeRendezVousAbsente(e)) throw e;
      await prisma.calendlyEvent.update({
        where: { id: eventId },
        data: sansColonnesTypeRendezVous(ecriture),
        select: { id: true },
      });
    }
  } catch (e) {
    capturerException(e);
    return { ok: false, reason: "db_write_failed" };
  }

  // Réservation bloquée (adresse interdite, réservation postérieure) : sortie anticipée
  // TOUJOURS — ni rapprochement, rattachement, fiche apporteur, relances, Meta, Plausible,
  // ni CRM. Seule l'alerte d'annulation part (sans adresse ni téléphone), quand la
  // réservation vient d'être annulée, par nous ou chez Calendly.
  if (bloque) {
    if (annule || canceled) {
      try {
        const rdv = {
          typeRendezVous,
          eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
        };
        await notifierSelonMode(
          {
            category: categorieAlerteCalendly("annulation", rdv),
            payload: {
              eventUri: eventId,
              inviteeEmail: "",
              annuleCarInterdit: true,
              ...(d.inviteeName ? { inviteeName: d.inviteeName } : {}),
              eventName: rdv.eventTypeName,
              typeRendezVous,
              ...(row.startTime ? { eventStartTime: row.startTime.toISOString() } : {}),
            },
            dedupKey: `cal-cancel-${eventId}`,
            dedupTtlSec: 86_400,
          },
          options.notifier,
          "calendly-enrich",
        );
      } catch (e) {
        capturerException(e);
      }
    }
    return { ok: true, updatedFields, answersText: d.answersText, bloque: true };
  }

  // ── Proposition de rapprochement avec une entreprise présentée (lot 5, 2026-11-25) ──
  // APRÈS l'écriture réussie (`enrichedAt` posé). L'outil PROPOSE, le dirigeant valide : rien
  // n'est validé ni envoyé ici. Interrupteur éteint : la fonction rend 0 sans lire la base.
  // Best-effort strict : un échec du rapprochement ne casse jamais l'enrichissement.
  try {
    await proposerPourRendezVous({ calendlyEventId: eventId, invitee: brutFrais?.invitee });
  } catch (e) {
    capturerException(erreurRapprochement(e), {
      tags: { service: "apporteurs-rapprochement-rdv" },
    });
  }

  // 🔴 SEULE L'ADRESSE QUE CALENDLY CONFIRME DECIDE D'UN RATTACHEMENT, et ce
  // n'est pas un exces de prudence : c'est la difference entre une ligne
  // parasite et le dossier d'un tiers.
  //
  // `/api/calendly/client-event` est une route PUBLIQUE qui ecrit
  // `inviteeEmail` depuis le corps de la requete. Son propre en-tete dit que la
  // porte reste ouverte a l'appel scripte informe (`Origin` en dur dans
  // `TRUSTED_ORIGINS`) et que « fabriquer une fiche au nom d'un tiers » reste
  // atteignable. Jusqu'ici, cela ne produisait qu'une ligne fausse.
  //
  // `setIfEmpty` (plus haut) n'ecrase JAMAIS un champ deja rempli : l'adresse
  // forgee survit donc a l'enrichissement. Lire `row.inviteeEmail` ici
  // reviendrait a rattacher automatiquement, en silence et sans trace, le
  // rendez-vous de quelqu'un au dossier apporteur d'une VICTIME choisie par
  // l'appelant — puis a afficher « echange reserve » sur ce dossier.
  //
  // 🔑 On echoue donc FERME : sans adresse confirmee par l'API, aucun
  // rattachement automatique. Le selecteur de la console reste la, et un admin
  // rattache a la main — ce qui laisse, lui, un auteur.
  const inviteeEmail = d.inviteeEmail ?? "";

  // ── Rattachement d'un échange apporteur à son dossier (2026-09-19) ──────────
  //
  // C'est ICI que l'adresse de l'invité devient connue : la capture depuis le
  // widget n'en porte aucune. Le rattachement se fait donc après l'écriture,
  // avec l'adresse fraîche. Il n'écrit que sur une ligne rattachée à rien, et
  // cette condition est posée dans sa requête d'écriture même.
  //
  // Best-effort strict : un rattachement raté laisse la fiche comme avant (le
  // sélecteur de la console reste là), il ne fait pas échouer l'enrichissement.
  let ficheRattachee: string | null = row.linkedSubmissionId ?? null;
  try {
    const issueRattachement = await rattacherEchangeApporteur({
      id: eventId,
      eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
      typeRendezVous,
      inviteeEmail,
      inviteeName: d.inviteeName ?? null,
      linkedSubmissionId: row.linkedSubmissionId,
      linkedJobApplicationId: row.linkedJobApplicationId,
    });
    // Aucune fiche apporteur, ni à l'adresse ni au nom (réservation sans formulaire) :
    // on la crée, sans e-mail, pour que « Retenu » puisse ouvrir le dossier (07/10).
    if (!issueRattachement.rattache && issueRattachement.motif === "aucun_dossier_apporteur") {
      try {
        await creerFicheDepuisRendezVous({
          eventId,
          email: inviteeEmail,
          nom: d.inviteeName ?? null,
          telephone: d.inviteePhone ?? row.inviteePhone ?? null,
          reponses: d.answersText ?? null,
        });
      } catch (e) {
        capturerException(e, { tags: { service: "calendly-fiche-rendez-vous" } });
      }
    }
    if (issueRattachement.rattache) {
      ficheRattachee = issueRattachement.submissionId;
      // Fiche née de la page vidéo : le message de la console dit la suite.
      // Sans bloc `vsl`, la requête ne touche rien (autres parcours inchangés).
      try {
        await majMessageVsl(
          issueRattachement.submissionId,
          "Échange réservé (inscription depuis la page vidéo /apporteur-affaires/video) — téléphone et réponse donnés.",
        );
      } catch (e) {
        capturerException(e, { tags: { service: "calendly-message-vsl" } });
      }
    }
  } catch (e) {
    capturerException(e, { tags: { service: "calendly-rattachement-apporteur" } });
  }
  // ── Visio réservée après une demande écrite depuis la page d'un collaborateur (E8b) ──
  // Même adresse CONFIRMÉE que ci-dessus. Best-effort : un échec ne casse jamais l'enrichissement.
  try {
    await rattacherVisioDemandePage({
      eventId,
      inviteeEmail,
      utmTerm: row.utmTerm,
      utmContent: row.utmContent,
      startTime: row.startTime,
      capturedAt: row.capturedAt,
    });
  } catch (e) {
    capturerException(e, { tags: { service: "calendly-rattachement-demande-page" } });
  }
  // ── Rattachement d'un échange FORMATEUR à sa candidature (lot F-CAL-2) ──────
  //
  // Interrupteur `formateurs.suivi_echange` COUPÉ (ligne absente) : rien, comme avant.
  // Allumé : le marqueur `fa-<id>` lu dans la réponse de l'API (jamais la colonne, que la
  // route publique peut avoir remplie), puis l'adresse confirmée ; le nom seul, jamais.
  if (
    estEchangeFormateur({
      typeRendezVous,
      eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
    })
  ) {
    try {
      if ((await lireEtatsEntree()).suivi_echange) {
        await rattacherEchangeFormateur(
          {
            id: eventId,
            eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
            typeRendezVous,
            inviteeEmail,
            inviteeName: d.inviteeName ?? null,
            linkedSubmissionId: row.linkedSubmissionId,
            linkedJobApplicationId: row.linkedJobApplicationId,
          },
          utm.utmContent,
        );
      }
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-rattachement-formateur" } });
    }
  }
  // ── La fiche rattachée, lue UNE fois (2026-10-10) ───────────────────────────
  // Une fiche de la page vidéo porte l'attribution d'origine de la personne
  // (annonce comprise) : on la recopie sur le rendez-vous, quel que soit le chemin
  // de la réservation (page merci, e-mail, autre appareil) — `attribution-origine.ts`.
  // Détails de la fiche rattachée QUAND elle vient de la page vidéo (sinon `null`) :
  // ils servent aussi à `Call Booked`, plus bas.
  let detailsFicheVideo: unknown = null;
  if (ficheRattachee) {
    try {
      const fiche = await prisma.submission.findUnique({
        where: { id: ficheRattachee },
        select: { details: true, deletedAt: true },
      });
      if (fiche && fiche.deletedAt === null && estFicheVideo(fiche.details)) {
        detailsFicheVideo = fiche.details;
        const recopie = recopieAttribution(
          {
            utmSource: (data["utmSource"] as string | undefined) ?? row.utmSource,
            utmMedium: (data["utmMedium"] as string | undefined) ?? row.utmMedium,
            utmCampaign: (data["utmCampaign"] as string | undefined) ?? row.utmCampaign,
            rawPayload: data["rawPayload"] ?? row.rawPayload,
          },
          attributionDeLaFiche(fiche.details),
          ficheRattachee,
          new Date(),
        );
        if (recopie) {
          await prisma.calendlyEvent.update({
            where: { id: eventId },
            data: recopie,
            select: { id: true },
          });
        }
      }
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-attribution-origine" } });
    }
  }

  // `Schedule` (Meta, serveur) : seulement si la réservation est rattachée à une
  // fiche — c'est elle qui porte la réponse à la bannière, la source de la
  // campagne et le `fbclid` horodaté. Fail-soft, borné à 3 s, ne lève jamais.
  if (scheduleMetaAEmettre && ficheRattachee && inviteeEmail) {
    try {
      await envoyerScheduleApporteur({
        calendlyEventId: eventId,
        submissionId: ficheRattachee,
        email: inviteeEmail,
        nom: d.inviteeName ?? row.inviteeName,
        telephone: d.inviteePhone ?? row.inviteePhone,
      });
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-schedule-meta" } });
    }
  }

  // `Call Booked` (serveur) : le libellé de campagne seulement, jamais une donnée
  // personnelle (règle de `plausible-serveur.ts`). Fail-soft, borné à 1,5 s.
  //
  // 2026-10-10 — SEULEMENT pour une réservation rattachée à une fiche venue de la
  // page vidéo : c'est l'objectif du TUNNEL (chemin de sa page merci). Avant, toute
  // réservation d'échange apporteur (Indeed, ancien formulaire, invitation) le
  // gonflait. Les autres réservations apporteur n'émettent rien ici (aucun autre
  // émetteur serveur n'existe pour elles). Propriété `annonce` = l'identifiant
  // d'annonce d'origine (`utm_content` gardé sur la fiche) : un libellé de
  // campagne, jamais une donnée personnelle.
  if (callBookedAEmettre && detailsFicheVideo !== null) {
    try {
      const annonce = attributionDeLaFiche(detailsFicheVideo).utm_content;
      await emettreEvenementPlausible({
        nom: "Call Booked",
        chemin: VSL_MERCI_PATH,
        props: {
          source: (data["utmSource"] as string | undefined) ?? row.utmSource ?? "direct",
          origine: "serveur",
          ...(annonce ? { annonce: annonce.slice(0, 100) } : {}),
        },
      });
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-call-booked-serveur" } });
    }
  }

  // ── Réservation d'un échange apporteur : les messages d'attente s'arrêtent ──
  // (tunnel vidéo, règles R1/R2 de 03-MESSAGES-ET-DECISIONS) : une personne qui
  // a RÉSERVÉ ne reçoit plus « votre inscription n'est pas terminée », ni les
  // rappels J+2 / J+7. Fait ICI, avec l'adresse que Calendly CONFIRME, et pas au
  // rattachement : il doit valoir même si la personne n'a aucune fiche, ou une
  // fiche déjà rattachée à la main. Retire des tâches, n'en crée aucune ; une
  // annulation ultérieure du créneau ne les rétablit pas. Best-effort strict.
  if (
    inviteeEmail &&
    estRendezVousApporteur({
      eventTypeName: (data["eventTypeName"] as string | undefined) ?? row.eventTypeName,
      typeRendezVous,
    })
  ) {
    try {
      await annulerRelancesLeadApporteur(
        inviteeEmail,
        "Envoi annulé : un échange apporteur a été réservé.",
      );
    } catch (e) {
      capturerException(e, { tags: { service: "calendly-annuler-relances-apporteur" } });
    }
  }
  // Le nom et le type de RDV viennent de la ligne, complétés par ce que
  // l'enrichissement vient d'écrire. Sans eux, l'alerte disait seulement
  // « annulation » + un identifiant technique : illisible depuis un téléphone,
  // et il fallait ouvrir la console pour savoir DE QUEL rendez-vous il s'agit.
  const inviteeName = (data["inviteeName"] as string | undefined) ?? row.inviteeName ?? undefined;
  const eventName = (data["eventTypeName"] as string | undefined) ?? row.eventTypeName ?? undefined;
  // L'horaire le plus récent : celui que l'enrichissement vient d'écrire s'il a
  // bougé, sinon celui de la ligne.
  const occurredAt = (data["startTime"] as Date | undefined) ?? row.startTime;

  // ── Synchro CRM (lot L2) ────────────────────────────────────────────────────
  //
  // Émise sur TRANSITION seulement (`canceled` / `noShow` sont déjà des gardes
  // de changement d'état) : chaque émission porte un `event_id` neuf, donc
  // re-sonder toutes les 10 minutes une ligne déjà annulée dupliquerait
  // l'interaction dans la timeline CRM.
  //
  // Sans adresse d'invité, pas de clé de personne — rien ne part, exactement
  // comme dans `discover.ts` et `admin-calendly/actions.ts`.
  //
  // `syncCalendlyEventToCrm` ne lève jamais et n'appelle aucun réseau (l'émission
  // part par l'outbox) ; le try/catch reste par principe : un échec de synchro ne
  // doit pas faire passer un enrichissement réussi pour un échec.
  if ((canceled || noShow) && inviteeEmail) {
    try {
      await syncCalendlyEventToCrm({
        kind: canceled ? "canceled" : "no_show",
        subjectRef: `site:calendly_event:${eventId}`,
        sourceSlug: "calendly",
        ...(occurredAt ? { occurredAt } : {}),
        person: {
          email: inviteeEmail,
          fullName: inviteeName ?? null,
          phone: (data["inviteePhone"] as string | undefined) ?? row.inviteePhone ?? null,
        },
        payload: {
          eventTypeName: eventName ?? row.eventTypeName,
          typeRendezVous,
          besoin,
          reponses,
          source: "api_poll",
        },
      });
    } catch (e) {
      capturerException(e);
    }
  }

  // Alerte Telegram sur les deux évènements qu'on avait rendus détectables. Les
  // catégories existaient depuis l'ADR 0030 mais n'avaient AUCUN émetteur : sans
  // webhook, rien ne pouvait constater une annulation. Best-effort strict —
  // `notify()` ne throw pas, et un échec d'alerte ne doit pas faire passer un
  // enrichissement réussi pour un échec.
  if (canceled || rescheduled) {
    try {
      // Décision Will 15/10 : un client part au salon « Clients » (tout le
      // détail), un candidat apporteur ou un formateur reste au salon 📅.
      const rdv = { typeRendezVous, eventTypeName: eventName ?? row.eventTypeName };
      const telephone =
        (data["inviteePhone"] as string | undefined) ?? row.inviteePhone ?? undefined;
      if (canceled) {
        // Le MOTIF ÉCRIT par la personne (`cancellation.reason`, API v2) — plus
        // jamais « Annulation constatée côté Calendly » à sa place.
        const annulation = d.cancellation ?? null;
        await notifierSelonMode(
          {
            category: categorieAlerteCalendly("annulation", rdv),
            payload: {
              eventUri: eventId,
              inviteeEmail,
              ...(annulation?.reason ? { reason: annulation.reason } : {}),
              ...(annulation?.canceledBy ? { canceledBy: annulation.canceledBy } : {}),
              ...(annulation?.cancelerType ? { cancelerType: annulation.cancelerType } : {}),
              ...(options.annuleDepuisLeSite ? { annuleDepuisLeSite: true } : {}),
              ...(inviteeName ? { inviteeName } : {}),
              ...(eventName ? { eventName } : {}),
              ...(telephone ? { inviteePhone: telephone } : {}),
              typeRendezVous,
              ...(row.startTime ? { eventStartTime: row.startTime.toISOString() } : {}),
            },
            // Une annulation ne doit être annoncée qu'une fois, même si
            // l'enrichissement est relancé à la main derrière.
            dedupKey: `cal-cancel-${eventId}`,
            dedupTtlSec: 86_400,
          },
          options.notifier,
          "calendly-enrich",
        );
      } else if (rescheduled && row.startTime && d.startTime) {
        const lieu = (data["location"] as string | undefined) ?? row.location ?? undefined;
        const cancelUrl = (data["cancelUrl"] as string | undefined) ?? row.cancelUrl ?? undefined;
        await notifierSelonMode(
          {
            category: categorieAlerteCalendly("report", rdv),
            payload: {
              eventUri: eventId,
              inviteeEmail,
              oldStart: row.startTime.toISOString(),
              newStart: d.startTime.toISOString(),
              ...(inviteeName ? { inviteeName } : {}),
              ...(eventName ? { eventName } : {}),
              ...(telephone ? { inviteePhone: telephone } : {}),
              typeRendezVous,
              ...(lieu ? { lieu } : {}),
              ...(cancelUrl ? { cancelUrl } : {}),
            },
            dedupKey: `cal-resched-${eventId}-${d.startTime.toISOString()}`,
            dedupTtlSec: 86_400,
          },
          options.notifier,
          "calendly-enrich",
        );
      }
    } catch (e) {
      capturerException(e);
    }
  }

  return { ok: true, updatedFields, answersText: d.answersText };
}
