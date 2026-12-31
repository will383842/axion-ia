// Hub notifications — format Telegram MarkdownV2 (Sprint Notif Infra 2026-05-26).
//
// MarkdownV2 nécessite l'échappement de 18 caractères réservés. Sinon Telegram
// renvoie `Bad Request: can't parse entities`. Cf.
// https://core.telegram.org/bots/api#markdownv2-style

import type {
  CrmSyncAlertKind,
  NotificationCategory,
  NotificationEvent,
  NatureReponseNonRemise,
  NotificationSeverity,
  PalierAlerteIncident,
  QuestionnairePreauditTelegram,
} from "./types";
import { telegramGroupFor, type CategorieClient, type TelegramGroup } from "./routing";
import { careerCategoryLabel } from "@/content/careers/categories";
import { adminPath } from "@/lib/admin-path";
import { SITE_URL } from "@/lib/site-url";
import { LIBELLE_CANAL, type CanalRendezVous } from "@/server/calendly/canal";
import { salonDuNom } from "@/server/calendly/rdv-salon";
import { typeEffectif } from "@/server/calendly/type-effectif";
import { estTypeRendezVous, type TypeRendezVous } from "@/server/calendly/type-rendez-vous";
import { lienConsole, prenomEtInitialeDepuisNomComplet } from "./personne";

const SEVERITY_EMOJI: Record<NotificationSeverity, string> = {
  info: "🟢",
  warn: "🟡",
  error: "🔴",
  critical: "🚨",
};

/**
 * En-tête de THÈME, posé en tête de message (refonte 2026-08-09).
 *
 * Sur Telegram il double le nom du groupe — utile, car le bandeau de
 * notification du téléphone ne montre pas toujours dans quel groupe on écrit.
 *
 * (Le canal WhatsApp, qui s'appuyait sur cet en-tête, est coupé depuis le 14/11/2026.)
 *
 * ⚠️ NE PAS déplacer en fin de message ni faire précéder d'autre chose.
 */
const THEME: Record<TelegramGroup, { emoji: string; label: string }> = {
  // Décision Will 15/10 : le salon des CLIENTS. Son message complet est rendu
  // par `format-clients.ts` ; ce thème ne sert qu'au gabarit allégé du repli.
  clients: { emoji: "🔥", label: "CLIENT" },
  calendly: { emoji: "📅", label: "CALENDLY" },
  candidatures: { emoji: "💼", label: "CANDIDATURE" },
  // Monteurs ET vidéastes de tournage depuis le 2026-09-26 : le même salon
  // reçoit les deux offres vidéo freelance, la ligne « Offre » les distingue.
  "monteur-video": { emoji: "🎬", label: "VIDÉO FREELANCE" },
  "commercial-memo": { emoji: "🧲", label: "COMMERCIAL MÉMO" },
  presse: { emoji: "📰", label: "PRESSE" },
  investisseurs: { emoji: "💰", label: "INVESTISSEUR" },
  interventions: { emoji: "🛠️", label: "INTERVENTION" },
  avis: { emoji: "⭐", label: "AVIS CLIENT" },
  messages: { emoji: "💬", label: "MESSAGE" },
  "crm-sync": { emoji: "🔗", label: "SYNCHRO CRM" },
  incidents: { emoji: "🚨", label: "INCIDENT DE DONNÉES" },
  "questionnaire-audit": { emoji: "📝", label: "QUESTIONNAIRE AUDIT" },
  tour: { emoji: "🚌", label: "TOUR FRANCE IA" },
  apporteurs: { emoji: "✍️", label: "APPORTEUR" },
  presentations: { emoji: "🏢", label: "ENTREPRISE PRÉSENTÉE" },
  "messages-apporteurs": { emoji: "💬", label: "MESSAGE APPORTEUR" },
  // Le salon général se nomme « 🔧 Axion-IA — Technique » dans Telegram (14/11/2026).
  system: { emoji: "🔔", label: "SYSTÈME" },
};

// Les titres ne portent plus d'emoji : depuis le 2026-08-09 l'iconographie vient
// du THÈME ci-dessus, seule source. Un `📰` dans le titre en plus du `📰` du
// thème donnait « 📰 PRESSE · 🟢 📰 Demande presse » — illisible.
const TITLES: Record<NotificationCategory, string> = {
  CONTACT_FORM_SUBMITTED: "Nouveau message contact",
  AUDIT_REQUEST_SUBMITTED: "Nouvelle demande d'audit IA",
  INTERVENTION_REQUEST_SUBMITTED: "Nouvelle demande d'intervention",
  IMPLEMENTATION_REQUEST_SUBMITTED: "Nouvelle demande d'implémentation",
  QUOTE_REQUEST_RECEIVED: "Nouvelle demande de devis",
  PRESS_REQUEST_SUBMITTED: "Demande presse / média",
  RECRUITMENT_RECEIVED: "Candidature spontanée",
  JOB_APPLICATION_RECEIVED: "Candidature à une offre",
  // Court : l'en-tête dit déjà « VIDÉO FREELANCE », et chaque caractère compte
  // contre le plafond de 800 du message (`channels/telegram.ts`).
  VIDEO_EDITOR_APPLICATION_RECEIVED: "Candidature",
  // « apporteur », jamais « commercial » (2026-09-19) : la personne recommande,
  // elle ne vend pas.
  COMMERCIAL_APPLICATION_RECEIVED: "Nouveau candidat apporteur",
  JOB_OFFERS_STALE: "Offres d'emploi à republier",
  JOB_APPLICATIONS_STALE: "Candidatures oubliées",
  REVIEW_SUBMITTED: "Nouvel avis à modérer",
  COLLABORATOR_REVIEW_SUBMITTED: "Nouvel avis de collaborateur à modérer",
  PODCAST_REQUEST_SUBMITTED: "Demande de tournage podcast",
  RGPD_REQUEST_SUBMITTED: "⚖️ Demande RGPD — délai 1 mois",
  SPEAKER_INVITATION_RECEIVED: "Invitation conférence",
  INVESTOR_INQUIRY_RECEIVED: "Demande investisseur / M&A",
  CUSTOMER_SUPPORT_REQUEST: "Support client",
  CHATBOT_LEAD_CAPTURED: "Nouveau lead chatbot",
  CHATBOT_ESCALATION: "Question chatbot sans réponse",
  NEWSLETTER_PENDING: "Newsletter — opt-in en attente",
  NEWSLETTER_CONFIRMED: "Newsletter — opt-in confirmé",
  NEWSLETTER_UNSUBSCRIBED: "Newsletter — désinscription",
  GUIDE_REQUESTED: "Guide IA — demande",
  TOUR_DEMANDE_RECUE: "Tour France IA : nouvelle demande",
  TOUR_VILLE_OUVERTE: "Tour France IA : VILLE OUVERTE",
  GUIDE_RECAP: "Guide IA — récapitulatif du jour",
  BOOKING_CREATED: "Nouvelle réservation",
  BOOKING_CANCELLED: "Réservation annulée",
  OPTION_POSTED: "Option 48h posée",
  OPTION_CONFIRMED: "Option confirmée",
  OPTION_REFUSED: "Option refusée",
  OPTION_EXPIRED: "Option expirée",
  // Titre de REPLI : le repli ne reçoit que la catégorie (aucune donnée), et
  // Telegram l'affiche quand le type d'événement manque. Sinon Telegram précise
  // « apporteur » ou « client » — cf. `titreDe`.
  CALENDLY_INVITEE_CREATED: "Nouvelle réservation",
  CALENDLY_INVITEE_CANCELED: "Rendez-vous annulé",
  CALENDLY_INVITEE_RESCHEDULED: "Rendez-vous déplacé",
  CLIENT_CALL_BOOKED: "Rendez-vous client réservé",
  CLIENT_CALL_CANCELED: "Rendez-vous client annulé",
  CLIENT_CALL_RESCHEDULED: "Rendez-vous client déplacé",
  ADMIN_REPLIED_TO_SUBMISSION: "Réponse admin envoyée",
  APPORTEUR_REPLIED: "Un candidat apporteur a répondu",
  CANDIDAT_REPLIED: "Un candidat a répondu par e-mail",
  TRAINER_DOSSIER_RECU: "Dossier de formateur reçu, à vérifier",
  QUESTIONNAIRE_PREAUDIT_REPONSE: "Questionnaire avant audit : réponse reçue",
  QUESTIONNAIRE_PREAUDIT_SUIVI: "Questionnaire avant audit : suivi",
  TRAINER_PIECE_DEPOSEE: "Pièce déposée par un formateur",
  TRAINER_CHANGEMENT_DEMANDE: "Demande de changement de coordonnées d'un formateur",
  FORMATEUR_REPLIED: "Un formateur indépendant a répondu par e-mail",
  CANDIDAT_SELF_ERASED: "Un candidat a supprimé sa candidature",
  DEPLOY_SUCCESS: "Déploiement réussi",
  DEPLOY_FAILED: "Échec déploiement",
  CONTROLE_MISE_EN_LIGNE: "Site en ligne : écart au contrôle",
  BACKUP_SUCCESS: "Sauvegarde réussie",
  BACKUP_FAILED: "Échec sauvegarde",
  INCIDENT_DETECTED: "Incident détecté",
  SEO_ALERTE_GRAVE: "Alerte SEO grave",
  SECURITY_ALERT: "Alerte sécurité",
  STRIPE_EVENT: "Stripe — événement",
  STRIPE_WEBHOOK_SIGNATURE_FAIL: "Stripe — signature webhook invalide",
  MONITORING_ALERT: "Alerte monitoring",
  CRM_SYNC_ALERT: "Synchro CRM — anomalie",
  DATA_INCIDENT_ALERT: "Délai CNIL de 72 h",
  REPONSE_NON_REMISE: "Une réponse n'est pas arrivée",
  CONTACT_REPLIED: "Nouvelle réponse d'une personne",
  PIECE_A_CONTRESIGNER: "Pièce à contresigner",
};

/**
 * Libellé humain de chaque anomalie de synchro.
 *
 * `Record<CrmSyncAlertKind, …>` : ajouter un `kind` sans son libellé ne compile
 * pas. Une alerte dont on ne saurait pas dire ce qu'elle signale ne vaudrait
 * pas mieux que pas d'alerte du tout.
 */
/** État de la lettre après une demande du guide, en clair (amendement de Will du 24/09). */
const LETTRE_LIBELLES: Record<
  | "inscrite"
  | "deja-abonnee"
  | "reinscription-proposee"
  | "opposition-maintenue"
  | "opposee"
  | "non-demandee",
  string
> = {
  inscrite: "inscrite",
  "deja-abonnee": "déjà abonnée",
  "reinscription-proposee": "désabonnée : réinscription proposée dans l'e-mail",
  "opposition-maintenue": "rebond dur : non inscrite",
  opposee: "opposée à la prospection : non inscrite",
  "non-demandee": "adresse personnelle, case non cochée",
};

const CRM_SYNC_ALERT_LABELS: Record<CrmSyncAlertKind, string> = {
  gave_up: "Abandon définitif — le lead n'arrivera pas au CRM",
  backlog: "File d'attente au-dessus du seuil",
  reconcile_gap: "Enregistrements source sans ligne d'outbox",
  reconcile_failed: "Échec du batch de réconciliation",
  scan_capped: "Balayage d'abonnés plafonné — un optout CRM peut être raté",
  reseau_canal: "Réseau apporteurs — envoi au CRM en panne",
  reseau_refus: "Réseau apporteurs — envoi à vérifier (refus, anomalie ou retrait)",
};

const MD_V2_RESERVED = /[_*[\]()~`>#+\-=|{}.!\\]/g;

/** Échappe les 18 caractères réservés MarkdownV2 de Telegram. */
export function escapeMarkdownV2(text: string): string {
  return text.replace(MD_V2_RESERVED, (c) => `\\${c}`);
}

// Inverse exacte de `escapeMarkdownV2` : retire le `\` que l'on a ajouté devant
// chaque caractère réservé. Comme TOUT le texte produit par `formatNotification`
// est passé par `escapeMarkdownV2`, chaque `\` présent EST un backslash d'échappement
// → l'inversion est exacte (aucune sur-suppression). Les marqueurs de structure
// `*label*` (gras) NE sont PAS précédés d'un `\` (ajoutés après échappement) donc
// ils survivent.
const MD_V2_UNESCAPE = /\\([_*[\]()~`>#+\-=|{}.!\\])/g;

/** Convertit un message MarkdownV2 (Telegram) en texte plain lisible. */
export function markdownV2ToPlain(text: string): string {
  return text.replace(MD_V2_UNESCAPE, "$1");
}

/** Formatte une date ISO/Date en Europe/Paris (style FR humain). */
export function formatParisDateTime(input: string | Date | undefined): string {
  if (!input) return "—";
  const d = typeof input === "string" ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(d);
}

/** Reconnaît un horodatage ISO 8601 — et RIEN d'autre. */
const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

/**
 * Rend lisible un champ qui porte tantôt un instant ISO, tantôt du texte libre.
 *
 * Les payloads Calendly mélangent les deux : `discover.ts` envoie un ISO quand
 * l'API a donné l'horaire, et la chaîne « (voir mail Calendly) » quand elle ne
 * l'a pas donné. Jusqu'ici les deux étaient affichés bruts — un
 * `2026-08-20T07:30:00.000Z` dans une notification de téléphone est illisible,
 * et c'est en plus de l'heure UTC, donc faux de deux heures pour un lecteur français.
 *
 * 🔴 Le test ISO est volontairement STRICT (pas un `new Date()` opportuniste) :
 * `new Date("2026")` est une date valide pour JavaScript, donc un texte libre
 * commençant par une année se ferait silencieusement réécrire en 1er janvier.
 */
export function humanDateOrText(value: string | undefined): string | undefined {
  if (!value) return undefined;
  return ISO_INSTANT.test(value) ? formatParisDateTime(value) : value;
}

/** Un lien `http(s)` de réunion, ou rien (numéro ou adresse ne partent pas). */
function lienDeReunion(lieu: string | undefined): string | undefined {
  return lieu && /^https?:\/\//i.test(lieu.trim()) ? lieu.trim() : undefined;
}

function formatKV(label: string, value: string | number | null | undefined): string | null {
  if (value === null || value === undefined || value === "") return null;
  return `• *${escapeMarkdownV2(label)}* : ${escapeMarkdownV2(String(value))}`;
}

/** Une ligne par champ, jamais le JSON entier. Les bornes gardent le message court. */
function lignesDeDetails(details: Record<string, unknown> | undefined): (string | null)[] {
  return Object.entries(details ?? {})
    .slice(0, 12)
    .map(([cle, valeur]) => {
      const texte = typeof valeur === "object" ? JSON.stringify(valeur) : String(valeur ?? "");
      return formatKV(cle.charAt(0).toUpperCase() + cle.slice(1), texte.slice(0, 200));
    });
}

/**
 * Extrait le corps texte des call-sites legacy passés via `sendTelegram()`
 * (`@/lib/telegram`), dont le payload a la forme `{ kind, details: { legacyBody } }`.
 * Retourne null si ce shape est absent.
 *
 * Sans ça, la branche INCIDENT_DETECTED (qui ne lit que title/url/statusCode/error)
 * rendait un message **vide** pour tout appel legacy `sendTelegram({ tag: "INCIDENT" })`,
 * et MONITORING_ALERT affichait le JSON brut `{"legacyBody":"…"}` illisible.
 */
function legacyBodyOf(payload: unknown): string | null {
  if (payload && typeof payload === "object" && "details" in payload) {
    const details = (payload as { details?: unknown }).details;
    if (details && typeof details === "object" && "legacyBody" in details) {
      const lb = (details as { legacyBody?: unknown }).legacyBody;
      if (typeof lb === "string" && lb.trim().length > 0) return lb;
    }
  }
  return null;
}

/**
 * Rend le format lisible, ou `undefined` s'il n'est pas établi.
 *
 * On ne fait PAS confiance à la chaîne reçue : le payload la déclare `string`
 * (deux émetteurs, dont un qui n'a pas l'information), donc une valeur hors
 * nomenclature est possible. Elle se tait plutôt que d'écrire un mot brut.
 */
function libelleFormat(v: string | undefined): string | undefined {
  if (v === undefined) return undefined;
  return v in LIBELLE_CANAL ? LIBELLE_CANAL[v as CanalRendezVous] : undefined;
}

/**
 * Titre d'une alerte Telegram : celui de la catégorie, précisé quand le
 * payload permet de dire À QUI s'adresse le rendez-vous (2026-09-19).
 *
 * Un échange avec un candidat apporteur et un appel de découverte client
 * tombent dans la même catégorie et le même salon (B6 : routage inchangé). Le
 * titre est donc le seul endroit où les distinguer sans ouvrir le message.
 *
 * 🔑 DÉRIVÉ du nom du type d'événement, que le payload porte déjà : AUCUN champ
 * n'est ajouté au contrat. Un payload d'avant se formate donc exactement comme
 * un payload d'aujourd'hui. Sans nom de type (payload incomplet), on garde le
 * titre neutre plutôt que d'affirmer « client » sans le savoir.
 */
//
// 🔑 Depuis le 2026-10-04 (chantier « Types de rendez-vous », lot L3), le
// payload peut porter le TYPE classé (`typeRendezVous`) et le service choisi
// (`besoin`). Tous deux FACULTATIFS : un payload d'avant, sans eux, se classe
// par le nom (`typeEffectif`), comme partout ailleurs.
function titreDe(event: NotificationEvent): string {
  if (event.category === "CALENDLY_INVITEE_CREATED" || event.category === "CLIENT_CALL_BOOKED") {
    const p = event.payload as { eventName?: unknown; typeRendezVous?: unknown; besoin?: unknown };
    const nomType = typeof p.eventName === "string" ? p.eventName : "";
    const typeClasse = estTypeRendezVous(p.typeRendezVous) ? p.typeRendezVous : null;
    if (nomType.trim() === "" && !typeClasse) return TITLES[event.category];
    const besoin = typeof p.besoin === "string" ? p.besoin : null;
    return titreReservation(
      typeEffectif({ typeRendezVous: typeClasse, eventTypeName: nomType }),
      nomType,
      besoin,
    );
  }
  if (
    event.category === "QUESTIONNAIRE_PREAUDIT_REPONSE" ||
    event.category === "QUESTIONNAIRE_PREAUDIT_SUIVI"
  ) {
    return titreQuestionnairePreaudit(event.payload);
  }
  return TITLES[event.category];
}

const MOTIFS_ARRET_LISIBLES: Readonly<Record<string, string>> = {
  reponse_dirigeant: "réponse du dirigeant",
  desinscription: "désinscription",
  will: "arrêtées par Will",
  clos: "questionnaire clos",
  expire: "lien expiré",
  supprime: "questionnaire redéposé ou supprimé",
  rebond: "adresse en rebond",
  opposition: "opposition",
  audit_proche: "trop près de l'audit",
};

/** Le titre d'un événement du questionnaire avant audit (2026-10-26). PUR. */
export function titreQuestionnairePreaudit(p: QuestionnairePreauditTelegram): string {
  const essai = p.essai === true ? "ESSAI · " : "";
  switch (p.evenement) {
    case "reponse":
      return `${essai}Questionnaire avant audit : réponse reçue`;
    case "invitation":
      return `${essai}Premier e-mail parti`;
    case "relance":
      return `${essai}Rappel ${p.rang ?? "?"} sur 3 parti`;
    case "arret":
      return `${essai}Rappels arrêtés : ${MOTIFS_ARRET_LISIBLES[p.motif ?? ""] ?? "arrêt"}`;
    case "retenu":
      return `${essai}Envoi retenu`;
  }
}

const PARCOURS_LISIBLE = {
  dirigeant: "dirigeant",
  collaborateur: "collaborateur",
  referent_it: "référent informatique",
} as const;

/**
 * Le corps (10 lignes au plus) : société, qui (prénom + initiale), réponses reçues sur
 * attendues, prochain rappel, motif sans adresse, lien de la console. ADR 0010. PUR.
 */
export function formatQuestionnairePreaudit(p: QuestionnairePreauditTelegram): string {
  const qui =
    p.qui !== undefined && p.qui !== ""
      ? `${p.qui}${p.parcours !== undefined ? ` (${PARCOURS_LISIBLE[p.parcours]})` : ""}`
      : undefined;
  const reponses =
    p.recues === undefined
      ? undefined
      : // Tant que le dirigeant n'a pas répondu, le nombre attendu est inconnu : on ne l'écrit pas
        // (« sur ? attendue » ne voulait rien dire).
        `${p.recues} reçue${p.recues > 1 ? "s" : ""}${
          p.attendues === undefined || p.attendues === null
            ? " (nombre attendu connu après la réponse du dirigeant)"
            : ` sur ${p.attendues} attendue${p.attendues > 1 ? "s" : ""}`
        } (dirigeant : ${p.dirigeantARepondu === true ? "a répondu" : "pas encore"})`;
  return [
    formatKV("Société", p.societe),
    formatKV("Qui", qui),
    formatKV("Réponses", reponses),
    formatKV(p.evenement === "invitation" ? "Rappels prévus" : "Rappels", p.prochaine),
    p.evenement === "retenu" ? formatKV("Motif", p.motif) : null,
    formatKV("Voir", lienConsole(p.chemin)),
  ]
    .filter((v): v is string => v !== null)
    .join("\n");
}

/** Longueur maximale du besoin recopié dans un titre d'alerte. */
const BESOIN_TITRE_MAX = 60;

/**
 * Le titre d'une réservation selon son type. « Appel client réservé » reste
 * le titre de tout ce qui n'est pas classé (`autre`) : c'était celui de tous
 * les rendez-vous non apporteurs, il ne change pas pour eux.
 */
export function titreReservation(
  type: TypeRendezVous,
  nomType: string,
  besoin: string | null,
): string {
  switch (type) {
    case "apporteur":
      return "Échange apporteur réservé";
    case "diagnostic":
      return "Diagnostic IA réservé";
    case "echange_projet": {
      const b = (besoin ?? "").trim();
      return b
        ? `Échange projet réservé — Besoin : ${b.length > BESOIN_TITRE_MAX ? `${b.slice(0, BESOIN_TITRE_MAX - 1)}…` : b}`
        : "Échange projet réservé";
    }
    case "salon":
      return salonDuNom(nomType) === "gofab" ? "Salon GOFAB réservé" : "Rendez-vous salon réservé";
    case "tour_de_france_ia":
      return "Tour France IA réservé";
    case "autre":
      return "Appel client réservé";
  }
}

function formatBody(event: NotificationEvent): string {
  switch (event.category) {
    case "CONTACT_FORM_SUBMITTED":
    case "AUDIT_REQUEST_SUBMITTED":
    case "INTERVENTION_REQUEST_SUBMITTED":
    case "IMPLEMENTATION_REQUEST_SUBMITTED":
    case "QUOTE_REQUEST_RECEIVED":
    case "PRESS_REQUEST_SUBMITTED":
    case "RECRUITMENT_RECEIVED":
    case "SPEAKER_INVITATION_RECEIVED":
    case "INVESTOR_INQUIRY_RECEIVED":
    case "CUSTOMER_SUPPORT_REQUEST": {
      // Décision du 11/10/2026 : prénom + initiale, jamais les coordonnées ni
      // le message. Le détail se lit sur la fiche, dont le lien clôt l'alerte.
      const p = event.payload;
      const lines = [
        formatKV("Personne", prenomEtInitialeDepuisNomComplet(p.contactName)),
        "ville" in p ? formatKV("Ville", p.ville) : null,
        "companyName" in p ? formatKV("Société", p.companyName) : null,
        "companySize" in p ? formatKV("Taille", p.companySize) : null,
        "budgetIndicative" in p ? formatKV("Budget", p.budgetIndicative) : null,
        "timingWeeks" in p ? formatKV("Timing", p.timingWeeks) : null,
        "subType" in p ? formatKV("Sous-type", p.subType) : null,
        "scope" in p ? formatKV("Scope", p.scope) : null,
        "urgency" in p ? formatKV("Urgence", p.urgency) : null,
        "budget" in p ? formatKV("Budget", p.budget) : null,
        // Champs spécifiques aux 5 demandes périphériques (Form v2)
        "outlet" in p ? formatKV("Média", p.outlet) : null,
        "deadline" in p ? formatKV("Deadline", p.deadline) : null,
        "position" in p ? formatKV("Poste visé", p.position) : null,
        "eventName" in p ? formatKV("Événement", p.eventName) : null,
        "eventDate" in p ? formatKV("Date événement", p.eventDate) : null,
        "firm" in p ? formatKV("Société", p.firm) : null,
        "source" in p ? formatKV("Source", p.source) : null,
        // Pièces jointes (2026-10-15) : le NOMBRE ANNONCÉ seulement — un nom de
        // fichier est du contenu saisi, et ne part pas sur Telegram (décision du
        // 11/10). L'alerte part avant les fichiers : la fiche dit lesquels sont reçus.
        "piecesJointes" in p && typeof p.piecesJointes === "number"
          ? formatKV("📎 Pièces jointes annoncées", p.piecesJointes)
          : null,
        formatKV("Locale", p.locale),
        formatKV("Voir la fiche", lienConsole(`contacts/messages/${p.submissionId}`)),
      ].filter((v): v is string => v !== null);
      return lines.join("\n");
    }
    case "VIDEO_EDITOR_APPLICATION_RECEIVED": {
      // Candidatures vidéo freelance (montage, tournage) — gabarit COMPACT.
      // Mesuré le 2026-09-26 : l'ancien gabarit (une ligne par champ, une par
      // question) dépassait le plafond de 10 lignes de `channels/telegram.ts`
      // et coupait le message au deuxième prix. Ici : identité et ville sur une
      // ligne, contact sur une ligne, les réponses déjà regroupées par
      // `labeledAnswers` (tous les prix sur « Prix »), et le lien console en
      // dernier. Plus de « Catégorie » : elle ne sert à rien pour trier.
      // Depuis le 11/10/2026 : ni coordonnées ni réponses (tarifs compris).
      const p = event.payload;
      const candidat = prenomEtInitialeDepuisNomComplet(p.contactName);
      return [
        formatKV("Candidat", p.city ? `${candidat} · ${p.city}` : candidat),
        // « Vidéaste freelance (F/H) » suffit à distinguer les deux offres : la
        // suite du titre (après le tiret long) est l'accroche de l'annonce.
        formatKV("Offre", p.offerTitle.split(" — ")[0]),
        p.antispamNonVerifie ? formatKV("Anti-spam", "non vérifié") : null,
        p.fichiersEcartes ? formatKV("Fichiers", "non enregistrés, à redemander") : null,
        p.autresEnAttente
          ? formatKV("Attention", "d'autres candidatures attendent en console, sans alerte")
          : null,
        formatKV("Voir en console", lienConsole(`contacts/candidatures/${p.applicationId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "JOB_APPLICATION_RECEIVED": {
      const p = event.payload;
      return [
        formatKV("Candidat", prenomEtInitialeDepuisNomComplet(p.contactName)),
        formatKV("Offre", p.offerTitle),
        p.offerCategory ? formatKV("Catégorie", careerCategoryLabel(p.offerCategory, true)) : null,
        p.city ? formatKV("Ville", p.city) : null,
        formatKV("CV", p.hasCv ? "joint ✅" : "non fourni"),
        p.hasPhoto ? formatKV("Photo", "jointe ✅") : null,
        p.antispamNonVerifie ? formatKV("Anti-spam", "non vérifié") : null,
        p.fichiersEcartes ? formatKV("Fichiers", "non enregistrés, à redemander") : null,
        p.autresEnAttente
          ? formatKV("Attention", "d'autres candidatures attendent en console, sans alerte")
          : null,
        formatKV("Voir en console", lienConsole(`contacts/candidatures/${p.applicationId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "COMMERCIAL_APPLICATION_RECEIVED": {
      // Message COURT par choix : les 6 champs qui permettent de juger la
      // candidature depuis l'écran verrouillé. Le récap complet (expériences,
      // pitch, message libre) vit dans l'email interne + la console.
      const p = event.payload;
      return [
        formatKV("Candidat", prenomEtInitialeDepuisNomComplet(p.contactName)),
        p.dejaConnu ? formatKV("Déjà connu(e)", "revenu(e) par la publicité") : null,
        p.ville ? formatKV("Ville", p.ville) : null,
        p.zone ? formatKV("Zone souhaitée", p.zone) : null,
        p.b2bYears ? formatKV("Expérience B2B", p.b2bYears) : null,
        p.availability ? formatKV("Disponible", p.availability) : null,
        formatKV("Utilise l'IA", p.usesAi ? "oui" : "non"),
        // Ouvre la fiche DIRECTEMENT sur le bloc d'invitation : le geste qui
        // suit l'alerte est d'inviter la personne à l'échange de 15 minutes.
        formatKV(
          "Voir en console",
          lienConsole(`contacts/commercial/${p.submissionId}#invitation`),
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "JOB_OFFERS_STALE": {
      const p = event.payload;
      const lines = p.offers.map((o) =>
        formatKV(o.kind === "statique" ? "Page statique" : "Offre", `${o.title} — ${o.daysOld} j`),
      );
      return [
        formatKV("Seuil", `${p.thresholdDays} jours sans republication`),
        ...lines,
        formatKV("Republier en console", `${SITE_URL}${adminPath("fr", "offres-emploi")}`),
        formatKV(
          "Règle",
          "republier UNIQUEMENT si l'offre est toujours ouverte (bouton Republier) — les pages statiques passent par une modif de code",
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "JOB_APPLICATIONS_STALE": {
      const p = event.payload;
      return [
        formatKV(
          "Jamais répondu",
          `${p.jamaisRepondu} dossier(s) — plus de ${p.seuilSansReponseJours} j depuis le dépôt`,
        ),
        formatKV(
          "Sans activité",
          `${p.sansActivite} dossier(s) — plus de ${p.seuilSansActiviteJours} j sans une ligne`,
        ),
        ...p.pires.map((d) =>
          formatKV(
            d.motif === "jamais_repondu" ? "Sans réponse" : "Endormi",
            `${d.offre} — ${d.jours} j`,
          ),
        ),
        // Une troncature ne doit jamais être muette, y compris sur Telegram :
        // sans cette ligne, le compteur se lirait comme un total.
        p.plafondAtteint
          ? formatKV("⚠️ Examen tronqué", "le plafond a été atteint, d'autres dossiers attendent")
          : null,
        formatKV("Ouvrir", `${SITE_URL}${adminPath("fr", "contacts/candidatures/pilotage")}`),
        formatKV(
          "Règle",
          "aucun statut n'a été changé et aucun message n'est parti — répondre reste un geste humain",
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "REVIEW_SUBMITTED": {
      const p = event.payload;
      return [
        formatKV("Auteur", prenomEtInitialeDepuisNomComplet(p.authorName)),
        formatKV("Note", `${p.rating}/5 ★`),
        p.companyName ? formatKV("Société", p.companyName) : null,
        p.clientSector ? formatKV("Secteur", p.clientSector) : null,
        p.city ? formatKV("Ville", p.city) : null,
        p.serviceLine ? formatKV("Service", p.serviceLine) : null,
        formatKV("Photo", p.hasPhoto ? "jointe ✅" : "aucune"),
        p.antispamNonVerifie ? formatKV("Anti-spam", "non vérifié") : null,
        p.autresEnAttente
          ? formatKV("Attention", "d'autres envois attendent en console, sans alerte")
          : null,
        formatKV("Modérer en console", lienConsole(`avis/${p.reviewId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "COLLABORATOR_REVIEW_SUBMITTED": {
      const p = event.payload;
      return [
        formatKV("Auteur", prenomEtInitialeDepuisNomComplet(p.authorName)),
        formatKV("Note", `${p.rating}/5 ★`),
        formatKV("Photo", p.hasPhoto ? "jointe ✅" : "aucune"),
        formatKV("Modérer en console", lienConsole(`avis/collaborateurs/${p.reviewId}`)),
      ].join("\n");
    }
    case "RGPD_REQUEST_SUBMITTED": {
      const p = event.payload;
      return [
        formatKV("Nature", p.type === "suppression" ? "Effacement (art. 17)" : "Accès (art. 15)"),
        // 🔴 `D5-5-06` — identité MASQUÉE : ce message part hors UE. Le lien
        // console qui suit est ce qui rend le masquage sans coût : l'équipe
        // clique et voit le dossier complet, au lieu de lire un nom dans
        // Telegram. Sans lui, la rédaction se paierait en aller-retours.
        formatKV("Personne", p.traineeNomMasque),
        formatKV("À traiter avant le", p.echeance),
        formatKV("Référence", p.demandeId),
        formatKV("Voir en console", `${SITE_URL}${adminPath("fr", "qualiopi/rgpd")}`),
      ].join("\n");
    }
    case "PODCAST_REQUEST_SUBMITTED": {
      const p = event.payload;
      return [
        formatKV("Entreprise", p.companyName),
        formatKV("Dirigeant", prenomEtInitialeDepuisNomComplet(p.leaderName)),
        formatKV("Ville du tournage", p.city),
        p.source ? formatKV("Source", p.source) : null,
        p.antispamNonVerifie ? formatKV("Anti-spam", "non vérifié") : null,
        p.autresEnAttente
          ? formatKV("Attention", "d'autres envois attendent en console, sans alerte")
          : null,
        formatKV("Voir en console", lienConsole(`podcast/${p.requestId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "NEWSLETTER_PENDING":
    case "NEWSLETTER_CONFIRMED":
    case "NEWSLETTER_UNSUBSCRIBED": {
      const p = event.payload;
      return [formatKV("Locale", p.locale), formatKV("Voir en console", lienConsole("newsletter"))]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "GUIDE_REQUESTED": {
      const p = event.payload;
      // Aucune adresse, même masquée (décision du 11/10/2026).
      return [
        formatKV("Provenance", p.source),
        formatKV("Lettre", LETTRE_LIBELLES[p.lettre]),
        formatKV("Envoi", p.envoi),
        formatKV("Première demande", p.nouvelle ? "oui" : "non (redemande)"),
        formatKV("Voir en console", lienConsole("newsletter/demandes-guide")),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "GUIDE_RECAP": {
      const p = event.payload;
      return [
        formatKV("Demandes (24 h)", p.demandes),
        formatKV("Guides envoyés (24 h)", p.envois),
        formatKV("Guides ouverts (24 h)", p.clics),
        formatKV("En attente d'envoi", p.enAttente),
        formatKV("Inscriptions à la lettre (24 h)", p.inscriptionsLettre),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "BOOKING_CREATED":
    case "BOOKING_CANCELLED":
    case "OPTION_POSTED":
    case "OPTION_CONFIRMED":
    case "OPTION_REFUSED":
    case "OPTION_EXPIRED": {
      // Ni e-mail ni motif saisi : prénom + initiale seulement.
      const p = event.payload as Record<string, string | number | undefined>;
      const order = [
        "bookingId",
        "serviceType",
        "bookingDate",
        "expiresAt",
        "admin",
        "cancelledBy",
      ];
      return [
        ...order.map((k) => formatKV(k, p[k])),
        typeof p.contactName === "string"
          ? formatKV("contact", prenomEtInitialeDepuisNomComplet(p.contactName))
          : null,
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CHATBOT_LEAD_CAPTURED": {
      const p = event.payload;
      return [
        formatKV("Personne", prenomEtInitialeDepuisNomComplet(p.contactName)),
        formatKV("Structure", p.companyName),
        formatKV("Voir la fiche", lienConsole(`contacts/messages/${p.submissionId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CHATBOT_ESCALATION": {
      const p = event.payload;
      return [
        formatKV("Contact", event.payload.contactEmail ? "fourni" : "non fourni"),
        formatKV("Escalade", p.escalationId),
        formatKV("Voir en console", lienConsole("chatbot/escalades")),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CALENDLY_INVITEE_CREATED":
    case "CLIENT_CALL_BOOKED": {
      const p = event.payload;
      // `eventUri` porte l'id de la ligne `calendly_events` (pas l'URI Calendly) :
      // c'est ce que passe `POST /api/calendly/client-event`. On en fait donc un
      // lien direct vers la fiche — l'alerte ne se contentait jusqu'ici d'afficher
      // un identifiant brut, inexploitable depuis le téléphone.
      return [
        formatKV("Type RDV", p.eventName),
        // En DEUXIÈME position : c'est le fait qui change ce que le lecteur doit
        // préparer — décrocher, ou ouvrir un lien. Plus bas, il se lirait après
        // les coordonnées, c'est-à-dire trop tard. Absent quand il n'est pas
        // établi : `formatKV` retire les valeurs nulles.
        formatKV("Format", libelleFormat(p.format)),
        // Juste après le format : quand on lit « Visio », la question suivante
        // est « où ? ». La faire descendre sous les coordonnées obligerait à
        // chercher, et l'alerte existe pour éviter de chercher.
        //
        // ⚠️ Seulement un LIEN de réunion : pour un appel ou un rendez-vous sur
        // place, Calendly y met le numéro ou l'adresse de l'invité.
        formatKV("Lieu", lienDeReunion(p.lieu)),
        formatKV("Invité", prenomEtInitialeDepuisNomComplet(p.inviteeName)),
        formatKV("Début", humanDateOrText(p.eventStartTime)),
        formatKV("Page", p.pageUrl),
        formatKV("UTM source", p.utmSource),
        formatKV("UTM campagne", p.utmCampaign),
        formatKV("Voir en console", lienConsole(`contacts/appels/${p.eventUri}`)),
        formatKV("Annuler / déplacer", p.cancelUrl),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CALENDLY_INVITEE_CANCELED":
    case "CLIENT_CALL_CANCELED": {
      const p = event.payload;
      return [
        formatKV("Type RDV", p.eventName),
        formatKV("Invité", prenomEtInitialeDepuisNomComplet(p.inviteeName)),
        formatKV("Était prévu le", humanDateOrText(p.eventStartTime)),
        formatKV("Voir en console", lienConsole(`contacts/appels/${p.eventUri}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CALENDLY_INVITEE_RESCHEDULED":
    case "CLIENT_CALL_RESCHEDULED": {
      const p = event.payload;
      return [
        formatKV("Type RDV", p.eventName),
        formatKV("Invité", prenomEtInitialeDepuisNomComplet(p.inviteeName)),
        formatKV("Avant", humanDateOrText(p.oldStart)),
        formatKV("Après", humanDateOrText(p.newStart)),
        formatKV("Voir en console", lienConsole(`contacts/appels/${p.eventUri}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "APPORTEUR_REPLIED": {
      const p = event.payload;
      return [
        formatKV("Candidat", prenomEtInitialeDepuisNomComplet(p.contactName)),
        formatKV(
          "Reçu le",
          new Date(p.receivedAt).toLocaleString("fr-FR", {
            timeZone: "Europe/Paris",
            dateStyle: "short",
            timeStyle: "short",
          }),
        ),
        formatKV("Rappels automatiques", "arrêtés"),
        formatKV(
          "Voir en console",
          lienConsole(`contacts/commercial/${p.submissionId}#reponses-recues`),
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CANDIDAT_REPLIED": {
      // Ni nom ni objet (relecture 2026-10-09) : le poste et le lien, c'est tout.
      const p = event.payload;
      return [
        formatKV("Poste", p.offerTitle),
        formatKV(
          "Reçu le",
          new Date(p.receivedAt).toLocaleString("fr-FR", {
            timeZone: "Europe/Paris",
            dateStyle: "short",
            timeStyle: "short",
          }),
        ),
        formatKV(
          "Voir en console",
          lienConsole(`contacts/candidatures/${p.applicationId}#reponses-recues`),
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "TOUR_DEMANDE_RECUE":
    case "TOUR_VILLE_OUVERTE": {
      // Minimisée : ville du référentiel, nombres, lien. Ni nom, ni adresse, ni ville saisie.
      const p = event.payload;
      const compte =
        event.category === "TOUR_DEMANDE_RECUE"
          ? formatKV("Compte pour la ville", event.payload.compte ? "oui" : "non (déjà comptée)")
          : null;
      return [
        formatKV("Ville", p.ville),
        formatKV("Demandes comptées", `${p.comptees} sur ${p.seuil}`),
        compte,
        formatKV(
          "Voir en console",
          lienConsole(
            p.villeCle === null
              ? "tunnels/tour/demandes"
              : `tunnels/tour/demandes?ville=${encodeURIComponent(p.villeCle)}`,
          ),
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "QUESTIONNAIRE_PREAUDIT_REPONSE":
    case "QUESTIONNAIRE_PREAUDIT_SUIVI":
      return formatQuestionnairePreaudit(event.payload);
    case "TRAINER_DOSSIER_RECU": {
      // Minimisée (L-ENV) : identifiant court, couleur du registre, lien. Rien d'autre.
      const p = event.payload;
      return [
        formatKV("Dossier", p.trainerId.slice(0, 8)),
        formatKV("Registre", p.registre),
        formatKV(
          "Vérifier et contresigner",
          `${SITE_URL}${adminPath("fr", "qualiopi/formateurs")}/${p.trainerId}/verifier`,
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "TRAINER_PIECE_DEPOSEE": {
      // F42, minimisée (lot E) : identifiant court, type de pièce, lien. Ni nom ni fichier.
      const p = event.payload;
      return [
        formatKV("Fiche", p.trainerId.slice(0, 8)),
        formatKV("Pièce", p.type),
        formatKV(
          "Voir en console",
          `${SITE_URL}${adminPath("fr", "qualiopi/formateurs")}/${p.trainerId}`,
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "TRAINER_CHANGEMENT_DEMANDE": {
      // Lot E (M12), minimisée : ni IBAN, ni adresse, ni nom. La nature et le lien W-7.
      const p = event.payload;
      return [
        formatKV("Fiche", p.trainerId.slice(0, 8)),
        formatKV("Demande", p.nature === "iban" ? "compte bancaire" : "adresse"),
        formatKV(
          "Vérifier (pas avant 48 h)",
          `${SITE_URL}${adminPath("fr", "qualiopi/formateurs/changements")}`,
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "FORMATEUR_REPLIED": {
      // Minimisée (CAMP-4) : identifiant court, heure, lien. Rien d'autre.
      const p = event.payload;
      return [
        formatKV("Fiche", p.trainerId.slice(0, 8)),
        formatKV(
          "Reçu le",
          new Date(p.receivedAt).toLocaleString("fr-FR", {
            timeZone: "Europe/Paris",
            dateStyle: "short",
            timeStyle: "short",
          }),
        ),
        formatKV(
          "Voir en console",
          `${SITE_URL}${adminPath("fr", "qualiopi/formateurs")}/${p.trainerId}`,
        ),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CANDIDAT_SELF_ERASED": {
      // Le dossier est effacé : pas de lien vers une fiche qui n'existe plus,
      // et aucune donnée nominative — le poste et l'heure.
      const p = event.payload;
      return [
        formatKV("Poste", p.offerTitle),
        formatKV(
          "Supprimée le",
          new Date(p.erasedAt).toLocaleString("fr-FR", {
            timeZone: "Europe/Paris",
            dateStyle: "short",
            timeStyle: "short",
          }),
        ),
        formatKV("Origine", "lien « Supprimer ma candidature » de nos e-mails"),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "ADMIN_REPLIED_TO_SUBMISSION": {
      const p = event.payload;
      return [
        formatKV("Par", p.repliedBy),
        formatKV("Voir la fiche", lienConsole(`contacts/messages/${p.submissionId}`)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "DEPLOY_SUCCESS":
    case "DEPLOY_FAILED":
    case "CONTROLE_MISE_EN_LIGNE": {
      const p = event.payload;
      return [
        formatKV("Branche", p.branch),
        formatKV("SHA", p.sha),
        formatKV("Auteur", p.actor),
        formatKV("Commit", p.subject?.slice(0, 160)),
        formatKV("Durée (s)", p.duration),
        formatKV("Erreur", p.error?.slice(0, 500)),
        formatKV("Run", p.runUrl),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "BACKUP_SUCCESS":
    case "BACKUP_FAILED": {
      const p = event.payload;
      return [
        formatKV("Type", p.type),
        formatKV("Taille (B)", p.size),
        formatKV("Erreur", p.error?.slice(0, 500)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "SEO_ALERTE_GRAVE": {
      const p = event.payload;
      return [
        formatKV("Alerte", p.titre),
        formatKV("Ce qui se passe", p.quoi),
        formatKV("Quoi faire", p.action),
        formatKV("Console", p.lien),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "INCIDENT_DETECTED": {
      const p = event.payload;
      const structured = [
        formatKV("Titre", p.title),
        formatKV("URL", p.url),
        formatKV("Statut HTTP", p.statusCode),
        formatKV("User", p.userId),
        formatKV("Erreur", p.error?.slice(0, 500)),
      ].filter((v): v is string => v !== null);
      if (structured.length > 0) return structured.join("\n");
      // Fallback legacy : `sendTelegram({ tag: "INCIDENT", body })` fournit
      // `{ details: { legacyBody } }` — sans ceci le message partait VIDE.
      const legacy = legacyBodyOf(p);
      return legacy ? escapeMarkdownV2(legacy) : "";
    }
    case "SECURITY_ALERT": {
      const p = event.payload;
      const legacy = legacyBodyOf(p);
      return [
        formatKV("Type", p.kind),
        formatKV("IP", p.ip),
        ...(legacy ? [escapeMarkdownV2(legacy.slice(0, 800))] : lignesDeDetails(p.details)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "STRIPE_EVENT": {
      const p = event.payload;
      return [
        formatKV("Type événement", p.eventType),
        formatKV("Object", p.objectId),
        formatKV("Montant", p.amount),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "STRIPE_WEBHOOK_SIGNATURE_FAIL": {
      const p = event.payload;
      return [formatKV("IP", p.ip)].filter((v): v is string => v !== null).join("\n");
    }
    case "MONITORING_ALERT": {
      const p = event.payload;
      // Priorité au corps lisible legacy (sendTelegram) — évite d'afficher le
      // JSON brut `{"legacyBody":"…"}` que voyaient les alertes web-vitals/review.
      const legacy = legacyBodyOf(p);
      if (legacy) return escapeMarkdownV2(legacy);
      return [
        formatKV("Type", p.kind),
        formatKV("Détails", JSON.stringify(p.details).slice(0, 800)),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "CRM_SYNC_ALERT": {
      const p = event.payload;
      return [
        formatKV("Anomalie", CRM_SYNC_ALERT_LABELS[p.kind]),
        formatKV("Nombre", p.count),
        formatKV("Source", p.subjectRef),
        formatKV("Détail", p.detail?.slice(0, 400)),
        formatKV("Console", `${SITE_URL}${adminPath("fr", "synchro-crm")}`),
      ]
        .filter((v): v is string => v !== null)
        .join("\n");
    }
    case "DATA_INCIDENT_ALERT": {
      const p = event.payload;
      return [
        escapeMarkdownV2(phraseAlerteIncident(p.numero, p.palier, new Date(p.echeance))),
        `Ouvrir la fiche : ${escapeMarkdownV2(lienFicheIncident(p.numero))}`,
      ].join("\n");
    }
    case "REPONSE_NON_REMISE":
      return lignesReponseNonRemise(event.payload)
        .map((l) => escapeMarkdownV2(l))
        .join("\n");
    case "PIECE_A_CONTRESIGNER":
      return escapeMarkdownV2(`${event.payload.texte} A contresigner dans la console.`);
    case "CONTACT_REPLIED":
      return lignesContactReplied(event.payload)
        .map((l) => escapeMarkdownV2(l))
        .join("\n");
  }
}

/** Ce que dit chaque nature de problème, en français simple (aucune donnée personnelle). */
const PHRASE_NATURE_NON_REMISE: Readonly<Record<NatureReponseNonRemise, string>> = {
  "adresse-inexistante": "l'adresse n'existe pas",
  refusee: "refusée par la messagerie de la personne",
  indesirable: "signalée comme indésirable par la personne",
  echec: "rien n'est parti (échec d'envoi)",
  incertain: "envoi incertain, à vérifier dans ZeptoMail avant de renvoyer",
  retardee: "retardée depuis plus de 24 h (boîte pleine ou serveur indisponible)",
};

/** « 11/12 », jour et mois à Paris. */
function jourMoisParis(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
  }).format(d);
}

/** « 10:30 », heure de Paris. */
function heureParis(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(d);
}

function dateValide(iso: string | undefined): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

/**
 * Les lignes (texte brut) de l'alerte « réponse non arrivée » : type de demande de catalogue,
 * dates, nature du problème et lien console. 🔴 Jamais d'adresse, de nom, d'objet ni d'extrait.
 */
export function lignesReponseNonRemise(
  p: Extract<NotificationEvent, { category: "REPONSE_NON_REMISE" }>["payload"],
): string[] {
  const recue = dateValide(p.recueLe);
  const envoyee = dateValide(p.envoyeeLe);
  const phrase = PHRASE_NATURE_NON_REMISE[p.nature];
  return [
    `Demande : ${p.typeDemande ?? "non précisée"}${recue ? `, reçue le ${jourMoisParis(recue)}` : ""}`,
    envoyee
      ? `Réponse partie le ${jourMoisParis(envoyee)} à ${heureParis(envoyee)} : ${phrase}`
      : `Réponse : ${phrase}`,
    `Ouvrir : ${lienConsole(`contacts/messages/${p.submissionId}`)}#echanges`,
  ];
}

/**
 * Les lignes (texte brut) de l'alerte « réponse reçue d'une personne » (lot L5c) : type de demande
 * de catalogue, état commercial, date et heure de la réponse, lien console. Le titre (« Nouvelle
 * réponse d'une personne ») vient de l'en-tête du message.
 * 🔴 Jamais de nom, d'initiale, d'adresse, d'objet ni d'extrait.
 */
export function lignesContactReplied(
  p: Extract<NotificationEvent, { category: "CONTACT_REPLIED" }>["payload"],
): string[] {
  const recue = dateValide(p.recueLe);
  const reponse = dateValide(p.receivedAt);
  const avant = p.pasRappelerAvant ? dateValide(p.pasRappelerAvant) : null;
  return [
    `Demande : ${p.typeDemande ?? "non précisée"}${recue ? `, reçue le ${jourMoisParis(recue)}` : ""}`,
    p.etat === "client" ? "Client" : "Prospect",
    ...(avant
      ? [
          `Une option d'appel est en cours : ne pas rappeler avant le ${jourMoisParis(avant)} à ${heureParis(avant)}.`,
        ]
      : []),
    reponse
      ? `Réponse reçue le ${jourMoisParis(reponse)} à ${heureParis(reponse)}`
      : "Réponse reçue",
    `Ouvrir : ${lienConsole(`contacts/messages/${p.submissionId}`)}#echanges`,
  ];
}

/** Le lien console de la fiche d'un incident. */
export function lienFicheIncident(numero: number): string {
  return `${SITE_URL}${adminPath("fr", `conformite-rgpd/incidents/${numero}`)}`;
}

/** « 14 octobre 2026 à 09:30 », heure de Paris. */
function echeanceLisible(d: Date): string {
  return new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "long",
    timeStyle: "short",
  }).format(d);
}

/**
 * La phrase d'une alerte d'incident. Elle ne porte QUE le numéro et l'échéance :
 * rien de ce qui a été saisi dans la fiche ne part sur Telegram.
 */
export function phraseAlerteIncident(
  numero: number,
  palier: PalierAlerteIncident,
  echeance: Date,
  maintenant: Date = new Date(),
): string {
  const quand = echeanceLisible(echeance);
  switch (palier) {
    case "declare":
      // Un incident découvert il y a plus de 72 h peut être déclaré tard : ne
      // jamais écrire « à décider avant » une date déjà passée.
      return echeance.getTime() > maintenant.getTime()
        ? `🚨 Incident de données n° ${numero} déclaré. À traiter : déclaration à la CNIL à décider avant le ${quand}.`
        : `🚨 Incident de données n° ${numero} déclaré. À traiter : le délai de 72 h pour décider de la déclaration à la CNIL est déjà dépassé (échéance le ${quand}).`;
    case "48h":
    case "24h":
    case "6h":
      return `⏰ Rappel : incident de données n° ${numero}, il reste moins de ${palier.replace("h", " h")} pour décider de la déclaration à la CNIL (avant le ${quand}).`;
    case "depasse":
      return `⛔ Incident de données n° ${numero} : délai de 72 h dépassé (échéance le ${quand}). La décision CNIL n'est toujours pas renseignée.`;
  }
}

/**
 * Première ligne d'une alerte CLIENT (décision Will 15/10) — la même sur
 * Telegram (salon « Clients ») et sur WhatsApp, pour que les deux se
 * reconnaissent d'un coup d'œil.
 */
export function enteteClient(category: CategorieClient): string {
  switch (category) {
    case "CLIENT_CALL_CANCELED":
      return "❌ ANNULATION CLIENT";
    case "CLIENT_CALL_RESCHEDULED":
      return "🔁 REPORT CLIENT";
    default:
      return "🔥 NOUVEAU CLIENT";
  }
}

export interface FormattedMessage {
  /** Texte MarkdownV2 prêt pour Telegram. */
  text: string;
}

/** Produit le message MarkdownV2 final pour Telegram. */
export function formatNotification(
  event: NotificationEvent,
  severity: NotificationSeverity,
): FormattedMessage {
  const emoji = SEVERITY_EMOJI[severity];
  const title = titreDe(event);
  const theme = THEME[telegramGroupFor(event.category)];
  const header =
    `${theme.emoji} *${escapeMarkdownV2(theme.label)}* · ` +
    `${emoji} *${escapeMarkdownV2(title)}*`;
  const body = formatBody(event);
  // Candidatures vidéo : pas de pied de message. Telegram affiche déjà l'heure,
  // et ses deux lignes (vide + date · catégorie) comptaient contre le plafond de
  // 10 lignes — elles poussaient le lien console hors du message.
  if (event.category === "VIDEO_EDITOR_APPLICATION_RECEIVED") {
    return { text: [header, "", body].join("\n") };
  }
  const footer = [
    `🕐 ${escapeMarkdownV2(formatParisDateTime(new Date()))}`,
    `🏷️ ${escapeMarkdownV2(event.category)}`,
  ].join(" · ");
  return { text: [header, "", body, "", footer].join("\n") };
}

/**
 * Variante plain-text dérivée de `formatNotification` (même corps, mêmes
 * champs), « déMarkdownisée ».
 *
 * ⚠️ WhatsApp est coupé (14/11/2026) : plus aucun message de ce type n'est envoyé.
 * Conservée parce qu'elle rend le message COMPLET en texte brut, ce dont
 * d'autres canaux pourraient avoir besoin.
 */
export function formatNotificationPlain(
  event: NotificationEvent,
  severity: NotificationSeverity,
): FormattedMessage {
  return { text: markdownV2ToPlain(formatNotification(event, severity).text) };
}
