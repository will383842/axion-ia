/**
 * Rebonds ZeptoMail — lecture du payload et rattachement à l'envoi.
 *
 * ## Le défaut que ce module ferme (`D5-3-02`)
 *
 * Un rebond dur était **indiscernable d'une remise réussie**. Le relais
 * acceptait le message — `EmailLog.status = "sent"` — le serveur destinataire
 * le refusait ensuite, et rien ne revenait dans le système.
 *
 * Une convocation « envoyée » pouvait n'être jamais arrivée. Et la console
 * offrait un filtre « Rejeté » (`SubmissionReplyStatus.bounced`) qu'**aucun code
 * n'écrivait jamais** : l'état avait été prévu à la conception — son commentaire
 * dit « confirmation delivery via webhook bounce/delivery » — et le webhook
 * n'avait jamais été construit.
 *
 * 🔑 C'est la forme inverse du défaut que cet audit rencontre partout : d'habitude
 * un lecteur sans écrivain ; ici un ÉTAT sans sa source.
 *
 * ## Le rattachement, et sa limite
 *
 * Le payload porte un `client_reference` — « référence unique côté client ».
 * ⚠️ **Le dépôt ne la pose PAS à l'envoi** : `sendEmail` ne transmet aucun
 * en-tête de corrélation à ZeptoMail. On rattache donc sur le **destinataire**
 * et une **fenêtre de temps**, ce qui est robuste mais pas exact : deux envois
 * au même destinataire dans la fenêtre sont départagés par le plus récent.
 *
 * Un rebond non rattaché n'est **jamais perdu** : il est signalé quand même.
 * Perdre le lien vaut mieux que perdre le fait.
 */

/** Événement de rebond, tel que ZeptoMail le poste. */
export interface RebondZeptomail {
  /** `hard` = adresse morte. `soft` = échec temporaire. */
  readonly type: "hard" | "soft";
  /** Destinataire en minuscules, ou `null` si le payload ne le porte pas. */
  readonly destinataire: string | null;
  readonly sujet: string | null;
  readonly motif: string | null;
  readonly diagnostic: string | null;
  /** Instant du rebond, ou `null` si illisible. */
  readonly survenuLe: Date | null;
  /** Identifiant unique de l'e-mail rebondi, côté fournisseur. */
  readonly requestId: string | null;
  /** Référence côté client, si un jour on la pose à l'envoi. */
  readonly clientReference: string | null;
}

function texte(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

function objet(v: unknown): Record<string, unknown> | null {
  return typeof v === "object" && v !== null && !Array.isArray(v)
    ? (v as Record<string, unknown>)
    : null;
}

/** Premier élément d'un tableau, ou la valeur elle-même : ZeptoMail envoie l'une ou l'autre forme. */
function enListe(v: unknown): unknown[] {
  return Array.isArray(v) ? v : v === undefined || v === null ? [] : [v];
}

function premierObjet(v: unknown): Record<string, unknown> {
  for (const e of enListe(v)) {
    const o = objet(e);
    if (o !== null) return o;
  }
  return {};
}

/**
 * Extrait le destinataire de la structure imbriquée du payload.
 *
 * ⚠️ `to` est un TABLEAU d'objets ; `email_address` y est un tableau OU un objet selon la version
 * du contrat. On retient le PREMIER destinataire lisible — le seul que nos envois transactionnels
 * utilisent.
 */
function extraireDestinataire(emailInfo: Record<string, unknown>): string | null {
  for (const entree of enListe(emailInfo["to"])) {
    const e = objet(entree);
    for (const a of enListe(e?.["email_address"])) {
      const adresse = texte(objet(a)?.["address"]);
      if (adresse !== null) return adresse.toLowerCase();
    }
  }
  return null;
}

/**
 * Lit TOUS les rebonds d'un payload de webhook ZeptoMail.
 *
 * 🔴 La charge réelle est faite de TABLEAUX (`event_name`, `event_message`, `event_data`,
 * `details`) et peut porter plusieurs événements. L'ancien lecteur n'acceptait que des objets : il
 * rendait `null` sur toute vraie charge, aucun rebond n'était écrit et l'adresse morte restait
 * sollicitée. La forme objet reste lue.
 *
 * Ne retient que `hardbounce` / `softbounce` : traiter un « ouvert » comme un rebond marquerait un
 * envoi réussi comme échoué. Ne lève jamais.
 */
export function lireRebonds(payload: unknown): RebondZeptomail[] {
  const racine = objet(payload);
  if (racine === null) return [];
  const noms = nomsEvenement(payload);
  const brutMessages = enListe(racine["event_message"]);
  // Un événement sans message reste un rebond (type connu, rien d'autre).
  const messages = brutMessages.length > 0 ? brutMessages : [{}];
  const rebonds: RebondZeptomail[] = [];
  messages.forEach((m, i) => {
    const nom = noms.length === 1 ? noms[0] : noms[i];
    if (nom !== "hardbounce" && nom !== "softbounce") return;
    const message = objet(m) ?? {};
    const emailInfo = objet(message["email_info"]) ?? {};
    const details = premierObjet(premierObjet(message["event_data"])["details"]);

    const brutTemps = texte(details["time"]);
    const survenuLe = brutTemps !== null ? new Date(brutTemps) : null;
    const rebondi = texte(details["bounced_recipient"])?.toLowerCase() ?? null;

    rebonds.push({
      type: nom === "hardbounce" ? "hard" : "soft",
      // `bounced_recipient` d'abord : avec plusieurs `to`, `to[0]` peut être l'adresse VALIDE.
      destinataire: rebondi ?? extraireDestinataire(emailInfo),
      sujet: texte(emailInfo["subject"]),
      motif: texte(details["reason"]),
      diagnostic: texte(details["diagnostic_message"]),
      // Un horodatage illisible ne doit pas produire une `Invalid Date` qui partirait en base :
      // Prisma la refuserait, et l'échec masquerait le rebond.
      survenuLe: survenuLe !== null && !Number.isNaN(survenuLe.getTime()) ? survenuLe : null,
      requestId: texte(message["request_id"]),
      clientReference: texte(emailInfo["client_reference"]),
    });
  });
  return rebonds;
}

/** Le premier rebond du payload, ou `null` si l'événement n'en est pas un. Ne lève jamais. */
export function lireRebond(payload: unknown): RebondZeptomail | null {
  return lireRebonds(payload)[0] ?? null;
}

/**
 * Le message est AUTHENTIFIÉ mais on n'y lit aucun rebond alors qu'il devrait en contenir un : le
 * nom dit « bounce », ou il n'y a aucun nom d'événement lisible. Un « ouvert » ou un clic n'est
 * pas illisible — c'est un événement dont on n'a rien à faire.
 */
export function estEvenementDeRebondIllisible(payload: unknown): boolean {
  const noms = nomsEvenement(payload);
  if (noms.length === 0) return true;
  if (!noms.some((n) => n.includes("bounce"))) return false;
  return lireRebonds(payload).length === 0;
}

/** Une plainte pour spam (« feedback loop ») : le destinataire a signalé le message comme indésirable. */
export interface PlainteZeptomail {
  /** Destinataire en minuscules, ou `null` si le payload ne le porte pas. */
  readonly destinataire: string | null;
  readonly requestId: string | null;
}

/**
 * Noms d'événement tenus pour une plainte. Liste COURTE à dessein : la documentation publique de
 * ZeptoMail ne confirme pas le nom exact de l'événement « Feedback loop ». Un nom trop large
 * produirait de faux positifs (une adresse écartée à tort) ; un nom absent laisse la fonction
 * inerte, ce qui est sans danger. Comparés sans tenir compte de la casse.
 */
const NOMS_PLAINTE: ReadonlySet<string> = new Set([
  "feedback_loop",
  "feedbackloop",
  "fbl",
  "spam_complaint",
  "complaint",
]);

/** Le nom de l'événement, qu'il soit une chaîne ou un tableau de chaînes (en minuscules). */
function nomsEvenement(payload: unknown): string[] {
  const brut = objet(payload)?.["event_name"];
  const liste = Array.isArray(brut) ? brut : [brut];
  return liste.flatMap((n) => {
    const t = texte(n);
    return t === null ? [] : [t.toLowerCase()];
  });
}

/**
 * Le nom d'un événement ignoré, pour le journal : rien d'autre que ce nom, 40 caractères au plus,
 * réduit à des caractères sûrs (un endpoint public ne journalise pas du texte libre).
 */
export function nomEvenementPourJournal(payload: unknown): string {
  const nom = nomsEvenement(payload).join(",");
  return nom.replace(/[^a-z0-9_,.-]/g, "?").slice(0, 40);
}

/**
 * Lit une plainte pour spam. Rend `null` si l'événement n'en est pas une (dont les rebonds : leur
 * chemin ne change pas). Ne lève jamais.
 */
export function lirePlainte(payload: unknown): PlainteZeptomail | null {
  const racine = objet(payload);
  if (racine === null) return null;
  if (!nomsEvenement(payload).some((n) => NOMS_PLAINTE.has(n))) return null;
  const message = premierObjet(racine["event_message"]);
  const emailInfo = objet(message["email_info"]) ?? {};
  return {
    destinataire: extraireDestinataire(emailInfo),
    requestId: texte(message["request_id"]),
  };
}

/**
 * Fenêtre de rattachement, en heures.
 *
 * Un rebond dur arrive en général en quelques secondes ; un rebond doux peut
 * suivre plusieurs heures de tentatives. 72 h couvre les deux sans risquer de
 * rattacher un rebond à un envoi d'une autre campagne — nos envois
 * transactionnels au même destinataire sont espacés de bien plus.
 */
export const FENETRE_RATTACHEMENT_HEURES = 72;
