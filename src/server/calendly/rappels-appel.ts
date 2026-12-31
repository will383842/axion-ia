import { resoudreConference } from "@/features/admin-rendezvous/visio-serveur";
import { canalDuRendezVous } from "@/server/calendly/canal";
import { liensPourEmail } from "@/server/calendly/liens-rendez-vous";
import { reservationDirecteActive } from "@/server/calendly/formulaire-reservation";
import { SITE_URL } from "@/lib/seo";
import { notify } from "@/server/notifications";
/**
 * Les trois messages d'un appel de découverte : confirmation, J-1, H-1.
 *
 * Ce module remplace `rappel-h1.ts` (2026-08-28, matin), dont il reprend
 * intégralement la logique. Il ne l'étend pas par copie : les trois passages
 * partagent **le même cœur**, et ne diffèrent que par leur configuration.
 *
 * ## Le défaut que ce module ferme
 *
 * Une personne qui réservait un appel ne recevait de nous **strictement rien**.
 * Son seul signal était une invitation d'agenda émise par Google au nom du
 * compte connecté à Calendly, que Gmail flanque d'un « expéditeur inconnu ·
 * Signaler comme spam ».
 *
 * ## 🔑 POURQUOI UN SEUL CŒUR ET PAS TROIS MODULES
 *
 * Les trois passages partagent exactement la même mécanique délicate : la
 * fenêtre plus large que la cadence, le plafond par passage, le refus d'écrire
 * un marqueur sur un envoi qui n'a pas eu lieu, l'exclusion des lignes
 * anonymisées. Trois copies auraient signifié trois endroits où corriger le
 * jour où l'une de ces règles change — et c'est toujours celle qu'on oublie qui
 * envoie un message à quelqu'un qui a demandé son effacement.
 *
 * Ce qui varie tient dans `PASSAGES` : un nom de job, un marqueur, une fenêtre.
 *
 * ## LA FENÊTRE, ET POURQUOI ELLE EST PLUS LARGE QUE LA CADENCE
 *
 * La passe tourne toutes les minutes. Les fenêtres des rappels font 15
 * minutes — QUINZE FOIS la cadence, délibérément : si un passage est sauté
 * (worker redémarré, base lente, file saturée), les deux suivants rattrapent.
 * Une fenêtre égale à la cadence perdrait le rappel au premier hoquet, et
 * personne ne le verrait.
 *
 * Conséquence assumée : le rappel part entre H-75 et H-60, pas à H-60 pile.
 * Pour un rappel, cette imprécision n'a aucun coût.
 *
 * ⚠️ **La confirmation n'a PAS de fenêtre** — elle part dès que la réservation
 * est vue, donc au prochain tick (≤ 1 min). Elle est bornée par le bas
 * seulement : `startTime > maintenant`, pour ne jamais confirmer un rendez-vous
 * déjà passé. C'est ce qui protège des lignes anciennes le jour où la colonne
 * est ajoutée à `NULL` sur toute la table.
 *
 * ## L'IDEMPOTENCE EST LA SEULE CHOSE QUI EMPÊCHE LA BOUCLE
 *
 * Avec une fenêtre de 15 minutes et une cadence de 1, chaque rendez-vous est vu
 * QUINZE FOIS. Sans marqueur, il recevrait quinze messages.
 *
 * 🔴 Les trois marqueurs sont **DISTINCTS**. Un marqueur unique pour trois
 * moments ferait taire les deux derniers : le premier envoi le poserait, et les
 * passages suivants ne verraient plus aucun candidat.
 *
 * 🔴 `enqueueEmail` NE LÈVE PAS : elle rend `{ enqueued }`. Écrire « envoyé »
 * sur un retour faux est le défaut `D5-1-C1` de ce dépôt : une trace qui affirme
 * un envoi qui n'a pas eu lieu est PIRE que pas de trace, parce qu'elle interdit
 * le rattrapage.
 */

import { prisma } from "@/lib/prisma";
import type { Prisma } from "../../../prisma/generated/client";
import { ERASED_PLACEHOLDER } from "@/lib/rgpd-erase";
import {
  HORS_ECHANGES_HORS_CLIENTS,
  HORS_ECHANGES_HORS_CLIENTS_PAR_NOM,
  SEULS_APPELS_APPORTEUR,
  SEULS_APPELS_APPORTEUR_PAR_NOM,
} from "@/server/calendly/appel-apporteur";
import {
  HORS_RDV_SALON,
  HORS_RDV_SALON_PAR_NOM,
  SEULS_RDV_SALON,
  SEULS_RDV_SALON_PAR_NOM,
  salonDuNom,
} from "@/server/calendly/rdv-salon";
import {
  besoinDuBrut,
  estColonneTypeRendezVousAbsente,
  villeDuBrut,
} from "@/server/calendly/type-rendez-vous";
import { typeEffectif } from "@/server/calendly/type-effectif";
import { enqueueEmail } from "@/server/queue/queues";
import { lienConsole, prenomEtInitialeDepuisNomComplet } from "@/server/notifications/personne";
import { dateDeReservation, reservationBloquee } from "./emails-bloques";
import type { MomentAppel } from "@/lib/email/templates/appel-rappel";
import type { MomentSalon } from "@/lib/email/templates/rdv-salon";

/**
 * Plafond par passage.
 *
 * Il ne protège pas d'un volume réel — il n'y a jamais 50 appels dans le même
 * quart d'heure. Il protège d'un EMBALLEMENT : si un marqueur cessait d'être
 * posé (colonne perdue à une migration, erreur de requête), la passe rejouerait
 * la même liste toutes les minutes. Le plafond borne les dégâts, et
 * `plafondAtteint` les rend visibles au lieu de les taire.
 */
const MAX_PAR_PASSAGE = 50;

/** Le marqueur d'idempotence propre à chaque moment. */
type ChampMarqueur =
  "confirmationEnvoyeeAt" | "rappelJ2EnvoyeAt" | "rappelJ1EnvoyeAt" | "rappelEnvoyeAt";

interface Passage {
  readonly moment: MomentAppel | MomentSalon;
  readonly job:
    | "appel-confirme"
    | "appel-rappel-j1"
    | "appel-rappel"
    | "apporteur-echange-confirme"
    | "apporteur-echange-rappel-j1"
    | "apporteur-echange-rappel"
    | "rdv-salon-confirme"
    | "rdv-salon-rappel-j2"
    | "rdv-salon-rappel-j1";
  /**
   * À QUI ce passage parle (2026-09-21).
   *
   * 🔑 Le canal est mutualisé, les MOTS ne le sont pas. Un client lit « votre
   * appel de découverte » et est vouvoyé ; un candidat apporteur lit « ton
   * échange » et est tutoyé. Réutiliser les messages clients pour les deux
   * ferait dire au candidat qu'il est un prospect — le vocabulaire que le
   * tunnel vient précisément de retirer.
   */
  readonly destinataire: "client" | "apporteur" | "salon";
  /**
   * Le filtre Prisma qui borne la population de CE passage.
   *
   * 🔴 Les deux filtres sont écrits en POSITIF et en NÉGATIF explicitement
   * (`appel-apporteur.ts`), jamais l'un dérivé de l'autre. Ensemble ils
   * couvrent tout, sans recouvrement : aucun rendez-vous ne peut recevoir les
   * deux jeux de messages, et aucun ne peut n'en recevoir aucun — SAUF un
   * échange formateur (lot F-CAL-1, 2026-10-09), volontairement hors de toutes
   * les populations : il ne reçoit aucun message de notre part, seulement
   * l'invitation d'agenda de Calendly.
   */
  readonly filtres: readonly (
    | typeof HORS_ECHANGES_HORS_CLIENTS
    | typeof SEULS_APPELS_APPORTEUR
    | typeof HORS_RDV_SALON
    | typeof SEULS_RDV_SALON
  )[];
  /**
   * Les MÊMES filtres sur le nom seul (2026-10-04) — repli quand la colonne
   * `type_rendez_vous` n'existe pas encore : le worker tourne le nouveau code
   * ~50 min avant la migration. Sans ce repli, chaque passage échouerait
   * pendant cette fenêtre, et un rappel J-1 ou H-1 (fenêtre de 15 min) dont
   * l'heure tombe dedans serait PERDU.
   */
  readonly filtresParNom: readonly (
    | typeof HORS_ECHANGES_HORS_CLIENTS_PAR_NOM
    | typeof SEULS_APPELS_APPORTEUR_PAR_NOM
    | typeof HORS_RDV_SALON_PAR_NOM
    | typeof SEULS_RDV_SALON_PAR_NOM
  )[];
  readonly marqueur: ChampMarqueur;
  /** `null` = pas de fenêtre : tout rendez-vous à venir est candidat. */
  readonly fenetre: { readonly minMinutes: number; readonly maxMinutes: number } | null;
  /** La confirmation cite la date ; les rappels disent « demain » ou rien. */
  readonly avecDate: boolean;
}

/**
 * 🔑 La table qui porte TOUTE la différence entre les trois messages.
 *
 * Ajouter un quatrième moment (J-7 ?) se fait ici et dans `COPY` du gabarit —
 * nulle part ailleurs.
 */
export const PASSAGES: readonly Passage[] = [
  {
    moment: "confirmation",
    job: "appel-confirme",
    destinataire: "client",
    filtres: [HORS_ECHANGES_HORS_CLIENTS, HORS_RDV_SALON],
    filtresParNom: [HORS_ECHANGES_HORS_CLIENTS_PAR_NOM, HORS_RDV_SALON_PAR_NOM],
    marqueur: "confirmationEnvoyeeAt",
    fenetre: null,
    avecDate: true,
  },
  {
    // 24 h → 24 h 15. Même largeur que H-1 : quinze fois la cadence.
    moment: "j1",
    job: "appel-rappel-j1",
    destinataire: "client",
    filtres: [HORS_ECHANGES_HORS_CLIENTS, HORS_RDV_SALON],
    filtresParNom: [HORS_ECHANGES_HORS_CLIENTS_PAR_NOM, HORS_RDV_SALON_PAR_NOM],
    marqueur: "rappelJ1EnvoyeAt",
    fenetre: { minMinutes: 1440, maxMinutes: 1455 },
    avecDate: false,
  },
  {
    moment: "h1",
    job: "appel-rappel",
    destinataire: "client",
    filtres: [HORS_ECHANGES_HORS_CLIENTS, HORS_RDV_SALON],
    filtresParNom: [HORS_ECHANGES_HORS_CLIENTS_PAR_NOM, HORS_RDV_SALON_PAR_NOM],
    marqueur: "rappelEnvoyeAt",
    fenetre: { minMinutes: 60, maxMinutes: 75 },
    avecDate: false,
  },
  // ── Les trois MÊMES moments, pour un candidat apporteur (2026-09-21) ────
  //
  // Mêmes fenêtres, mêmes marqueurs, même plafond : un échange apporteur et un
  // appel client sont deux LIGNES distinctes, donc les colonnes de marquage ne
  // se marchent pas dessus. Aucune migration.
  {
    moment: "confirmation",
    job: "apporteur-echange-confirme",
    destinataire: "apporteur",
    filtres: [SEULS_APPELS_APPORTEUR],
    filtresParNom: [SEULS_APPELS_APPORTEUR_PAR_NOM],
    marqueur: "confirmationEnvoyeeAt",
    fenetre: null,
    avecDate: true,
  },
  {
    moment: "j1",
    job: "apporteur-echange-rappel-j1",
    destinataire: "apporteur",
    filtres: [SEULS_APPELS_APPORTEUR],
    filtresParNom: [SEULS_APPELS_APPORTEUR_PAR_NOM],
    marqueur: "rappelJ1EnvoyeAt",
    fenetre: { minMinutes: 1440, maxMinutes: 1455 },
    avecDate: false,
  },
  {
    moment: "h1",
    job: "apporteur-echange-rappel",
    destinataire: "apporteur",
    filtres: [SEULS_APPELS_APPORTEUR],
    filtresParNom: [SEULS_APPELS_APPORTEUR_PAR_NOM],
    marqueur: "rappelEnvoyeAt",
    fenetre: { minMinutes: 60, maxMinutes: 75 },
    avecDate: false,
  },
  // ── Rencontre sur un SALON (2026-09-29, GOFAB) ───────────────────────────
  //
  // Confirmation, J-2, J-1 — et PAS de H-1 : une heure avant, la personne est
  // déjà en route ou sur le salon. Le J-2 laisse le temps de s'inscrire comme
  // visiteur. Le J-1 réutilise le marqueur `rappelJ1EnvoyeAt` : une rencontre
  // salon est une LIGNE distincte d'un appel, les colonnes ne se marchent pas
  // dessus.
  //
  // 🔑 `HORS_ECHANGES_HORS_CLIENTS` en plus de `SEULS_RDV_SALON` : un nom qui
  // contiendrait les deux mots reste un échange apporteur (`rdv-salon.ts`) ; un
  // nom « salon » qui dit aussi « formateur » ne reçoit rien (lot F-CAL-1).
  {
    moment: "confirmation",
    job: "rdv-salon-confirme",
    destinataire: "salon",
    filtres: [SEULS_RDV_SALON, HORS_ECHANGES_HORS_CLIENTS],
    filtresParNom: [SEULS_RDV_SALON_PAR_NOM, HORS_ECHANGES_HORS_CLIENTS_PAR_NOM],
    marqueur: "confirmationEnvoyeeAt",
    fenetre: null,
    avecDate: true,
  },
  {
    // 48 h → 48 h 15. Même largeur que les autres rappels : quinze fois la cadence.
    moment: "j2",
    job: "rdv-salon-rappel-j2",
    destinataire: "salon",
    filtres: [SEULS_RDV_SALON, HORS_ECHANGES_HORS_CLIENTS],
    filtresParNom: [SEULS_RDV_SALON_PAR_NOM, HORS_ECHANGES_HORS_CLIENTS_PAR_NOM],
    marqueur: "rappelJ2EnvoyeAt",
    fenetre: { minMinutes: 2880, maxMinutes: 2895 },
    avecDate: true,
  },
  {
    moment: "j1",
    job: "rdv-salon-rappel-j1",
    destinataire: "salon",
    filtres: [SEULS_RDV_SALON, HORS_ECHANGES_HORS_CLIENTS],
    filtresParNom: [SEULS_RDV_SALON_PAR_NOM, HORS_ECHANGES_HORS_CLIENTS_PAR_NOM],
    marqueur: "rappelJ1EnvoyeAt",
    fenetre: { minMinutes: 1440, maxMinutes: 1455 },
    avecDate: false,
  },
] as const;

export interface PassageResultat {
  readonly ok: boolean;
  readonly moment: MomentAppel | MomentSalon;
  /** Rendez-vous entrés dans la fenêtre à ce passage. */
  readonly candidats: number;
  /** Messages réellement mis en file. */
  readonly envoyes: number;
  /** Mises en file refusées — le marqueur n'est PAS posé, on réessaiera. */
  readonly echecs: number;
  /** Présent seulement si le plafond a mordu — jamais de troncature muette. */
  readonly plafondAtteint?: true;
  readonly raison?: string;
}

/** Heure de début, telle qu'un humain la lit à Paris. */
function heureParis(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

/** Date de début, telle qu'un humain la lit à Paris (« mardi 2 septembre »). */
function dateParis(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(d);
}

/**
 * Le prénom, ou à défaut ce que Calendly a transmis.
 *
 * Une salutation vide (« Bonjour , ») est pire qu'une salutation générique : la
 * première a l'air cassée, la seconde a l'air sobre. Le gabarit rend « Bonjour, »
 * quand cette fonction retourne une chaîne vide.
 */
function prenomOuDefaut(nomComplet: string | null): string {
  const propre = (nomComplet ?? "").trim();
  if (!propre || propre === ERASED_PLACEHOLDER) return "";
  return propre.split(/\s+/)[0] ?? "";
}

/**
 * Le filtre du marqueur, en objets Prisma explicites.
 *
 * ⚠️ Écrit par `switch` et non par clé dynamique : une clé calculée
 * (`{ [p.marqueur]: null }`) passe le typage de Prisma sans qu'il vérifie que le
 * champ existe. Une faute de frappe donnerait alors un `where` qui ne filtre
 * rien — donc un message à chaque passage, à chaque personne.
 */
function filtreNonEnvoye(marqueur: ChampMarqueur) {
  switch (marqueur) {
    case "confirmationEnvoyeeAt":
      return { confirmationEnvoyeeAt: null };
    case "rappelJ2EnvoyeAt":
      return { rappelJ2EnvoyeAt: null };
    case "rappelJ1EnvoyeAt":
      return { rappelJ1EnvoyeAt: null };
    case "rappelEnvoyeAt":
      return { rappelEnvoyeAt: null };
  }
}

/** Le marqueur à poser, même raison qu'au-dessus. */
function marqueurPose(marqueur: ChampMarqueur, quand: Date) {
  switch (marqueur) {
    case "confirmationEnvoyeeAt":
      return { confirmationEnvoyeeAt: quand };
    case "rappelJ2EnvoyeAt":
      return { rappelJ2EnvoyeAt: quand };
    case "rappelJ1EnvoyeAt":
      return { rappelJ1EnvoyeAt: quand };
    case "rappelEnvoyeAt":
      return { rappelEnvoyeAt: quand };
  }
}

/** Une ligne candidate, avec ou sans la colonne du type (repli avant migration). */
interface CandidatRappel {
  id: string;
  inviteeName: string | null;
  inviteeEmail: string | null;
  startTime: Date | null;
  endTime: Date | null;
  location: string | null;
  rawPayload: unknown;
  cancelUrl: string | null;
  rescheduleUrl: string | null;
  eventTypeName: string;
  capturedAt: Date;
  typeRendezVous?: string | null;
}

/**
 * Le type et le besoin transmis au gabarit client. Le type passe par
 * `typeEffectif` — colonne, sinon nom — comme partout ailleurs.
 */
export function champsTypeClient(rdv: {
  readonly typeRendezVous?: string | null | undefined;
  readonly eventTypeName?: string | null | undefined;
  readonly rawPayload?: unknown;
}): { typeRendezVous: string; besoin?: string } {
  const type = typeEffectif(rdv);
  // Échange projet : le service choisi. Tour France IA : la ville (même champ du gabarit).
  const besoin =
    type === "echange_projet"
      ? besoinDuBrut(rdv.rawPayload)
      : type === "tour_de_france_ia"
        ? villeDuBrut(rdv.rawPayload)
        : null;
  return { typeRendezVous: type, ...(besoin ? { besoin } : {}) };
}

/** `invitee.created_at` de la charge brute de l'API Calendly, sinon undefined. */
function creeLeDuBrut(brut: unknown): unknown {
  if (!brut || typeof brut !== "object" || Array.isArray(brut)) return undefined;
  const invitee = (brut as Record<string, unknown>)["invitee"];
  if (!invitee || typeof invitee !== "object" || Array.isArray(invitee)) return undefined;
  return (invitee as Record<string, unknown>)["created_at"];
}

/**
 * Exécute UN passage. Ne lève jamais : un cron ne doit pas rougir parce qu'une
 * base a hoqueté.
 */
export async function executerPassage(
  p: Passage,
  nowMs: number = Date.now(),
): Promise<PassageResultat> {
  const VIDE = { moment: p.moment, candidats: 0, envoyes: 0, echecs: 0 } as const;

  const bornesTemps = p.fenetre
    ? {
        gte: new Date(nowMs + p.fenetre.minMinutes * 60_000),
        lt: new Date(nowMs + p.fenetre.maxMinutes * 60_000),
      }
    : // Confirmation : tout ce qui est encore à venir. La borne basse est
      // essentielle — sans elle, l'ajout de la colonne à `NULL` ferait écrire à
      // tous les rendez-vous passés de l'historique.
      { gt: new Date(nowMs) };

  // Les colonnes lues, communes aux deux requêtes (avec et sans la colonne
  // du type). Le repli ne retire QUE `typeRendezVous`.
  const selectCommun = {
    id: true,
    inviteeName: true,
    inviteeEmail: true,
    startTime: true,
    endTime: true,
    location: true,
    // Nécessaire pour dériver le FORMAT du `type` que Calendly pose, plutôt
    // que de la forme du texte : `location` est éditable à la main, donc sa
    // forme ne fait pas foi (cf. `calendly/canal.ts`).
    rawPayload: true,
    cancelUrl: true,
    rescheduleUrl: true,
    // Le salon (lieu, accès) se déduit du NOM du type d'événement ; le type
    // classé se replie aussi sur lui quand la colonne est NULL.
    eventTypeName: true,
    // Date de la réservation : la garde « adresse interdite » ne vaut que pour une réservation
    // postérieure à l'interdiction.
    capturedAt: true,
  } as const;

  const lire = async (
    filtres: Passage["filtres"] | Passage["filtresParNom"],
    avecType: boolean,
  ): Promise<CandidatRappel[]> => {
    const where: Prisma.CalendlyEventWhereInput = {
      // Un rendez-vous annulé, terminé ou marqué absent n'a rien à dire.
      status: "scheduled",
      startTime: bornesTemps,
      ...filtreNonEnvoye(p.marqueur),
      inviteeEmail: { not: null },
      // 🔴 Une ligne ANONYMISÉE ne reçoit rien. Son adresse est synthétique
      // (`erased:…@erased.local`) : lui écrire ferait rebondir un message vers
      // un domaine qui n'existe pas, au nom d'une personne qui a précisément
      // demandé qu'on l'oublie. Le marqueur est IMPORTÉ de la chaîne
      // d'effacement, jamais recopié.
      NOT: { inviteeName: ERASED_PLACEHOLDER },
      // 🔑 CHAQUE passage borne sa propre population (2026-09-21) : les
      // trois messages clients excluent les échanges apporteur, les trois
      // messages apporteur ne visent qu'eux. Les deux filtres sont écrits
      // explicitement, jamais dérivés l'un de l'autre.
      //
      // ⚠️ Cette ligne portait auparavant `HORS_APPELS_APPORTEUR` en dur,
      // justifié par « Calendly envoie sa propre confirmation ». C'ÉTAIT
      // FAUX — relevé dans le compte le 2026-09-21 : Calendly envoie une
      // INVITATION D'AGENDA, ses rappels par e-mail sont `Off` et aucun
      // workflow n'existe. Le candidat ne recevait donc rien de personne.
      //
      // 🔴 Une fiche mise à la corbeille ne reçoit plus de rappel : sa personne n'est plus suivie.
      // Écrit en `OR` explicite (pas `NOT`) : un échange sans fiche liée reste concerné.
      AND: [...filtres],
      OR: [{ linkedSubmissionId: null }, { linkedSubmission: { is: { deletedAt: null } } }],
    };
    const requete = {
      where,
      orderBy: { startTime: "asc" as const },
      take: MAX_PAR_PASSAGE + 1,
    };
    // Deux appels plutôt qu'un `select` conditionnel : Prisma type mal un
    // `select` qui est une union.
    return avecType
      ? prisma.calendlyEvent.findMany({
          ...requete,
          select: { ...selectCommun, typeRendezVous: true },
        })
      : prisma.calendlyEvent.findMany({ ...requete, select: selectCommun });
  };

  let candidats: CandidatRappel[];
  try {
    candidats = await lire(p.filtres, true);
  } catch (e) {
    if (!estColonneTypeRendezVousAbsente(e)) {
      return {
        ok: false,
        ...VIDE,
        raison: `db_read_failed:${e instanceof Error ? e.message : String(e)}`,
      };
    }
    // Fenêtre app/worker : la migration n'est pas encore passée. Les mêmes
    // populations, sur le nom seul — exactement le comportement d'avant.
    try {
      candidats = await lire(p.filtresParNom, false);
    } catch (e2) {
      return {
        ok: false,
        ...VIDE,
        raison: `db_read_failed:${e2 instanceof Error ? e2.message : String(e2)}`,
      };
    }
  }

  const plafondAtteint = candidats.length > MAX_PAR_PASSAGE;
  const aTraiter = plafondAtteint ? candidats.slice(0, MAX_PAR_PASSAGE) : candidats;

  let envoyes = 0;
  let echecs = 0;

  for (const rdv of aTraiter) {
    if (!rdv.startTime || !rdv.inviteeEmail) continue;
    // Adresse interdite de réservation : aucune confirmation ni rappel.
    // Date de réservation : celle de l'API Calendly (comme à l'enrichissement), à défaut la capture.
    const reserveLe = dateDeReservation(creeLeDuBrut(rdv.rawPayload), rdv.capturedAt);
    if (await reservationBloquee({ email: rdv.inviteeEmail, reserveLe })) continue;

    // La durée réelle, dérivée des deux bornes du rendez-vous — jamais un
    // chiffre écrit à la main. C'est le même défaut que la page annonçait :
    // « 30 minutes » recopié pendant que l'event-type en durait 45.
    const dureeMinutes = rdv.endTime
      ? Math.round((rdv.endTime.getTime() - rdv.startTime.getTime()) / 60_000)
      : null;

    const format = canalDuRendezVous(rdv.location, rdv.rawPayload);
    const lienUtilisable = /^https?:\/\//i.test((rdv.location ?? "").trim());

    // 🔴 UNE VISIO SANS LIEN NE SE DÉCOUVRE PLUS À L'HEURE DU RENDEZ-VOUS.
    //
    // Calendly crée la conférence de façon asynchrone, et le lien peut ne
    // jamais arriver — connexion agenda expirée, quota Google, panne. Dans ce
    // cas le rendez-vous existe, les trois e-mails partent, et le vide se
    // découvre au moment de se connecter, des deux côtés en même temps.
    //
    // On le dit à H-1, et pas plus tôt, pour deux raisons : c'est le dernier
    // moment où l'on peut encore agir, et c'est celui où l'absence devient
    // certaine plutôt que probable — `refresh` a eu des dizaines de passages
    // pour poser le lien depuis la réservation.
    //
    // L'e-mail part quand même : il renvoie vers l'invitation d'agenda, qui
    // portera le lien s'il finit par exister. Alerter n'est pas retenir.
    if (p.moment === "h1" && p.destinataire !== "salon" && format === "visio" && !lienUtilisable) {
      try {
        await notify({
          category: "MONITORING_ALERT",
          severity: "critical",
          payload: {
            kind: "visio_sans_lien",
            details: {
              legacyBody:
                `Rendez-vous en VISIO dans une heure, sans lien de connexion.

` +
                `Invité : ${prenomEtInitialeDepuisNomComplet(rdv.inviteeName)}
` +
                `Heure : ${heureParis(rdv.startTime)} (heure de Paris)

` +
                `Calendly n'a pas créé le lien de réunion, ou ne l'a pas transmis. ` +
                `Le prospect a reçu ses e-mails et sera renvoyé vers l'invitation ` +
                `d'agenda. Vérifier la connexion Google Agenda côté Calendly, et ` +
                `au besoin envoyer un lien à la main.\n\n` +
                `Voir la fiche : ${lienConsole(`contacts/appels/${rdv.id}`)}`,
            },
          },
          // Une par rendez-vous : le passage H-1 repasse toutes les quelques
          // minutes dans sa fenêtre, on ne veut pas d'un chapelet d'alertes.
          dedupKey: `visio-sans-lien:${rdv.id}`,
          dedupTtlSec: 6 * 3600,
        });
      } catch (e) {
        // Une alerte qui échoue ne doit pas empêcher le rappel de partir.
        console.warn(
          `[${p.job}] alerte visio-sans-lien impossible : ${e instanceof Error ? e.message : String(e)}`,
        );
      }
    }

    // 🔑 NOS liens quand le drapeau est allumé, ceux de Calendly sinon.
    //
    // Ce n'est pas un remplacement de valeur mais un changement de NATURE : les
    // liens Calendly sont LUS en base, les nôtres sont CALCULÉS ici, parce que
    // leur durée de vie dépend de l'heure du rendez-vous.
    const liens = await liensPourEmail({
      rendezVousId: rdv.id,
      debut: rdv.startTime,
      locale: "fr",
      origine: SITE_URL,
      replis: { cancelUrl: rdv.cancelUrl, rescheduleUrl: rdv.rescheduleUrl },
      actif: reservationDirecteActive(),
    });

    // Calendly enregistre pour un Meet une redirection `calendly.com/events/…` : l'e-mail
    // porte le vrai lien. Résolution en échec (ou autre lieu) : la valeur en base, et il part.
    const lieu = rdv.location
      ? ((await resoudreConference(rdv.location)) ?? rdv.location)
      : rdv.location;

    let miseEnFile: { enqueued: boolean } | null = null;
    try {
      miseEnFile = await enqueueEmail(p.job, rdv.inviteeEmail, "fr", {
        moment: p.moment,
        prenom: prenomOuDefaut(rdv.inviteeName),
        heure: heureParis(rdv.startTime),
        ...(p.avecDate ? { date: dateParis(rdv.startTime) } : {}),
        ...(dureeMinutes && dureeMinutes > 0 ? { dureeMinutes } : {}),
        ...(lieu ? { lieu } : {}),
        // 🔑 Dérivé ICI, où la charge brute est disponible — et pas dans le
        // gabarit, qui ne voit que le texte. Le gabarit sait retomber sur la
        // forme, mais c'est son dernier recours : un rendez-vous en visio dont
        // le lieu aurait été ressaisi à la main annoncerait sinon un appel.
        format,
        // Rencontre salon : la clé du salon, dont le gabarit tire lieu et accès.
        ...(p.destinataire === "salon" ? { salon: salonDuNom(rdv.eventTypeName) } : {}),
        // Client (2026-10-04) : le TYPE, dont le gabarit tire surtitre, objet
        // et texte (« votre diagnostic IA », « votre échange projet »), et le
        // service choisi pour un échange projet. Les gabarits apporteur et
        // salon ne les lisent pas : rien ne leur est ajouté.
        ...(p.destinataire === "client" ? champsTypeClient(rdv) : {}),
        // ⚠️ Le repli reste utile APRÈS l'allumage : si la signature échoue, on
        // préfère un lien Calendly qui marche à un e-mail sans aucun moyen
        // d'annuler. Un prospect qui ne peut pas se décommander ne prévient
        // pas — il ne vient pas.
        ...liens,
      });
    } catch (e) {
      console.warn(
        `[${p.job}] mise en file impossible pour ${rdv.id} : ${e instanceof Error ? e.message : String(e)}`,
      );
    }

    // 🔴 LE MARQUEUR N'EST POSÉ QUE SUR UN SUCCÈS RÉEL.
    if (!miseEnFile?.enqueued) {
      echecs += 1;
      continue;
    }

    try {
      await prisma.calendlyEvent.update({
        where: { id: rdv.id },
        data: marqueurPose(p.marqueur, new Date(nowMs)),
        // 🔑 `select` ÉTROIT (2026-10-04) : sans lui, Prisma relit TOUTES les
        // colonnes de la ligne. Pendant la fenêtre app/worker (le worker tourne
        // le nouveau code ~50 min avant la migration), une colonne pas encore
        // posée ferait échouer CETTE écriture — message parti, marqueur non
        // posé, donc renvoyé à chaque passage.
        select: { id: true },
      });
      envoyes += 1;
    } catch (e) {
      // Le message est parti mais le marqueur n'a pas pu être posé : le passage
      // suivant renverra. Un doublon vaut mieux qu'un silence, et il faut que ça
      // se voie.
      console.error(
        `[${p.job}] ⚠️ message ENVOYÉ mais marqueur NON POSÉ pour ${rdv.id} — un doublon est possible : ${e instanceof Error ? e.message : String(e)}`,
      );
      envoyes += 1;
    }
  }

  return {
    ok: true,
    moment: p.moment,
    candidats: aTraiter.length,
    envoyes,
    echecs,
    ...(plafondAtteint ? { plafondAtteint: true as const } : {}),
  };
}

/**
 * Exécute les trois passages, dans l'ordre.
 *
 * ⚠️ L'ordre compte à la marge : un rendez-vous réservé pour dans 70 minutes
 * reçoit sa confirmation ET son rappel H-1 au même tick. C'est voulu — le
 * supprimer demanderait de taire l'un des deux, et taire une confirmation parce
 * que l'appel est proche est le mauvais choix : c'est justement là qu'elle sert.
 */
export async function envoyerMessagesAppel(
  nowMs: number = Date.now(),
): Promise<readonly PassageResultat[]> {
  const resultats: PassageResultat[] = [];
  for (const p of PASSAGES) {
    resultats.push(await executerPassage(p, nowMs));
  }
  return resultats;
}
