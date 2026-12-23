// Client API Calendly v2 — résolution des URI captées côté client (ADR 0036).
//
// POURQUOI CE MODULE EXISTE
// -------------------------
// L'Embed JS Calendly (mode gratuit, cf. ADR 0030) émet un postMessage
// `calendly.event_scheduled` dont le payload ne contient QUE deux champs :
//
//   { event: { uri: "https://api.calendly.com/scheduled_events/<uuid>" },
//     invitee: { uri: ".../scheduled_events/<uuid>/invitees/<uuid>" } }
//
// Ni nom, ni email, ni horaire — Calendly retient volontairement les PII côté
// navigateur. Le code d'origine lisait `payload.invitee.name` / `.email`, des
// champs qui n'existent tout simplement pas dans ce payload : la table
// `calendly_events` s'est donc remplie de lignes sans contact ni heure, et
// l'admin devait tout ressaisir depuis Gmail.
//
// Le seul moyen de récupérer ces données est de RÉSOUDRE les URI côté serveur
// via l'API Calendly v2, authentifiée par un Personal Access Token.
//
// CONTRAT D'ACTIVATION
// --------------------
// Tout ce module est INERTE tant que `CALENDLY_API_TOKEN` est absent :
// `isCalendlyApiConfigured()` renvoie false et `fetchCalendlyInvitee()` renvoie
// `{ ok: false, reason: "not_configured" }` sans émettre la moindre requête.
// Le comportement du produit est alors STRICTEMENT celui d'aujourd'hui
// (capture de l'URI, complétion manuelle). Poser le token active
// l'enrichissement, sans autre changement de code ni redeploy applicatif.
//
// ⚠️ Non vérifié à l'écriture : Calendly documente l'API v2 comme accessible
// via Personal Access Token, mais les sources publiques divergent sur sa
// disponibilité exacte au palier gratuit (certaines la disent ouverte à tous
// les plans, d'autres réservée à partir de Standard). C'est précisément
// pourquoi l'échec est traité comme un cas nominal : un 401/403 est journalisé
// en `reason: "forbidden"`, n'interrompt jamais la capture, et laisse le flux
// manuel intact. Poser le token est le test décisif.

// Lecture directe de `process.env` — même convention que
// les canaux de `src/server/notifications/`. Le proxy `@/env` refuse
// d'être touché hors contexte serveur strict, ce qui casserait les tests de la
// route de capture ; la variable reste déclarée et validée dans `src/env.ts`.

import { nomDeLInvite } from "@/lib/calendly/nom-invite";

const CALENDLY_API_BASE = "https://api.calendly.com";
/** L'appel est déclenché dans le chemin d'une balise POST navigateur : on ne
 *  bloque jamais plus de 5 s, quitte à laisser la ligne non enrichie. */
const TIMEOUT_MS = 5_000;

/** `invitee.cancellation` de l'API Calendly v2, réduit à ce que l'alerte lit. */
export interface AnnulationCalendly {
  reason: string | null;
  canceledBy: string | null;
  cancelerType: string | null;
}

export interface CalendlyInviteeData {
  inviteeName: string | null;
  inviteeEmail: string | null;
  inviteePhone: string | null;
  startTime: Date | null;
  endTime: Date | null;
  timezone: string | null;
  location: string | null;
  /** `active` | `canceled` côté Calendly → mappé par l'appelant. */
  calendlyStatus: string | null;
  /**
   * L'hôte a marqué l'invité ABSENT dans Calendly (« Mark as no-show »).
   *
   * 🔴 Ce champ existait dans la réponse et n'était pas lu. On en a longtemps
   * conclu, à tort, que « l'API ne connaît que active/canceled, elle ne sait pas
   * ce qui s'est passé pendant l'appel » : c'est vrai pour « honoré », c'est
   * FAUX pour « absent ». L'invitee porte `no_show`, valant `null` quand rien
   * n'est déclaré et un objet `{ uri, created_at }` quand l'absence l'a été.
   *
   * Conséquence : un no-show déclaré dans l'agenda peut remonter tout seul, sans
   * ressaisie en console. Voir `enrich.ts`.
   */
  noShow: boolean;
  cancelUrl: string | null;
  rescheduleUrl: string | null;
  /** Nom humain de l'event-type (ex « Premier contact — 45 min »). */
  eventTypeName: string | null;
  /**
   * Réponses libres du formulaire de réservation (hors question téléphone,
   * déjà portée par `inviteePhone`), concaténées « Question : Réponse ».
   * C'est le CONTENU que l'invité a écrit — demande Will 2026-08-12 : le
   * recevoir dans la notification, pas seulement les métadonnées du RDV.
   */
  answersText: string | null;
  /**
   * L'annulation telle que Calendly la rapporte (`invitee.cancellation`, API
   * v2) : le MOTIF ÉCRIT par la personne, qui a annulé, et si c'est l'invité ou
   * l'hôte. `null` tant que le rendez-vous n'est pas annulé.
   *
   * Décision Will 15/10 : l'alerte d'annulation affichait « Annulation
   * constatée côté Calendly » alors que l'API donnait le vrai motif.
   * Facultatif dans le type : les doubles de test d'avant ne le portent pas.
   */
  cancellation?: AnnulationCalendly | null;
  /**
   * Les deux objets Calendry bruts, tels que l'API vient de les rendre.
   *
   * 🔴 EXISTE POUR UNE RAISON PRÉCISE. La fiche d'appel affiche une charge brute
   * qui n'était écrite QU'À LA CAPTURE et jamais rafraîchie ensuite. Elle
   * vieillissait donc sur place pendant que le statut, lui, se mettait à jour :
   * le 2026-08-27, une fiche annoncait « Annulé » au-dessus d'un JSON qui disait
   * encore `"status": "active"`. Deux vérités d'âges différents, côte à côte, et
   * rien pour le dire. Signalé par Will le jour même.
   *
   * On remonte donc le brut à chaque enrichissement pour qu'il cesse de mentir.
   * `event` peut être vide : sa lecture est optionnelle et son échec ne doit pas
   * annuler les données de l'invité.
   */
  raw: {
    readonly invitee: Record<string, unknown>;
    readonly event: Record<string, unknown>;
  };
}

export type CalendlyFetchResult =
  | { ok: true; data: CalendlyInviteeData }
  | {
      ok: false;
      /**
       * `not_configured` : pas de token → module inerte, cas nominal.
       * `forbidden`      : 401/403 → token invalide ou plan sans accès API.
       * `not_found`      : 404 → event supprimé côté Calendly.
       * `http_error`     : autre statut.
       * `network_error`  : timeout / DNS / TLS.
       * `bad_uri`        : URI absente ou hors du domaine api.calendly.com.
       */
      reason:
        "not_configured" | "forbidden" | "not_found" | "http_error" | "network_error" | "bad_uri";
      status?: number;
    };

/** Vrai si un Personal Access Token est configuré. Aucun appel réseau. */
export function isCalendlyApiConfigured(): boolean {
  return Boolean(process.env.CALENDLY_API_TOKEN?.trim());
}

/**
 * Refuse toute URI qui ne pointe pas exactement sur `api.calendly.com`.
 *
 * L'URI provient d'un postMessage : même avec le contrôle d'origine côté
 * client, elle reste une donnée non fiable côté serveur. Sans ce garde-fou,
 * une URI forgée transformerait l'enrichissement en SSRF *avec* le token
 * Calendly dans l'en-tête `Authorization`.
 */
function isValidCalendlyUri(uri: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(uri);
  } catch {
    return false;
  }
  return parsed.protocol === "https:" && parsed.hostname === "api.calendly.com";
}

/**
 * Types de « lieu » Calendly qui désignent en fait un appel téléphonique.
 *
 * 🔴 `physical` N'Y EST PLUS (2026-10-04). Un lieu `physical` est une ADRESSE
 * (« Salon GOFAB — Arena Saint-Étienne… ») : le ranger ici faisait du salon un
 * « Téléphone » en console et au CRM, via le miroir de `canal.ts`. Une adresse
 * n'est jamais un numéro à composer, même quand elle commence par un chiffre.
 */
const PHONE_LOCATION_TYPES = new Set(["outbound_call", "inbound_call"]);

/**
 * Extrait le numéro de l'invité, dans l'ordre de fiabilité décroissante :
 * rappel SMS → question dédiée du formulaire → « lieu » quand le type d'event
 * est un appel téléphonique.
 *
 * Ce dernier cas n'est pas un raffinement : sur le type d'event réellement
 * utilisé par Axion-IA, Calendly range le numéro de l'invité dans
 * `event.location` (`type: "outbound_call"`). Sans lui, la fiche affichait le
 * numéro dans « Lieu / URL Meet » et laissait « Téléphone » vide — constaté en
 * production le 2026-07-29 sur la première réservation enrichie.
 */
function extractPhone(
  questionsAndAnswers: unknown,
  textReminderNumber: unknown,
  locationRaw?: unknown,
): string | null {
  if (typeof textReminderNumber === "string" && textReminderNumber.trim()) {
    return textReminderNumber.trim().slice(0, 40);
  }
  if (Array.isArray(questionsAndAnswers)) {
    for (const qa of questionsAndAnswers) {
      if (typeof qa !== "object" || qa === null) continue;
      const q = (qa as { question?: unknown }).question;
      const a = (qa as { answer?: unknown }).answer;
      if (typeof q !== "string" || typeof a !== "string" || !a.trim()) continue;
      if (/t[ée]l[ée]phone|phone|mobile|portable/i.test(q)) return a.trim().slice(0, 40);
    }
  }
  if (typeof locationRaw === "object" && locationRaw !== null) {
    const loc = locationRaw as Record<string, unknown>;
    const type = typeof loc["type"] === "string" ? (loc["type"] as string) : "";
    const value = typeof loc["location"] === "string" ? (loc["location"] as string).trim() : "";
    // Garde-fou : ne jamais recopier une URL de visio dans un champ téléphone.
    const looksLikePhone = /^[+\d][\d\s.()-]{5,}$/.test(value);
    if (PHONE_LOCATION_TYPES.has(type) && looksLikePhone) return value.slice(0, 40);
  }
  return null;
}

/**
 * Concatène les réponses libres du formulaire en « Q : R » lisibles, en
 * excluant la question téléphone (même regex que `extractPhone` — sinon le
 * numéro apparaîtrait deux fois dans la notification).
 */
export function extractAnswersText(questionsAndAnswers: unknown): string | null {
  if (!Array.isArray(questionsAndAnswers)) return null;
  const parts: string[] = [];
  for (const qa of questionsAndAnswers) {
    if (typeof qa !== "object" || qa === null) continue;
    const q = (qa as { question?: unknown }).question;
    const a = (qa as { answer?: unknown }).answer;
    if (typeof q !== "string" || typeof a !== "string" || !a.trim()) continue;
    if (/t[ée]l[ée]phone|phone|mobile|portable/i.test(q)) continue;
    parts.push(`${q.trim()} : ${a.trim()}`);
  }
  return parts.length > 0 ? couperSansCasser(parts.join(" · "), 600) : null;
}

function parseDate(value: unknown): Date | null {
  if (typeof value !== "string") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

/** Coupe sans casser un emoji en deux (même règle que `couperTexte` de
 * type-rendez-vous.ts, gardée locale pour ne pas créer de dépendance) : ces textes partent au CRM. */
function couperSansCasser(texte: string, max: number): string {
  if (texte.length <= max) return texte;
  const coupe = texte.slice(0, max);
  const dernier = coupe.charCodeAt(coupe.length - 1);
  return dernier >= 0xd800 && dernier <= 0xdbff ? coupe.slice(0, -1) : coupe;
}

function stringOrNull(value: unknown, max: number): string | null {
  return typeof value === "string" && value.trim() ? couperSansCasser(value.trim(), max) : null;
}

async function calendlyGet(uri: string, token: string): Promise<CalendlyFetchResult | unknown> {
  let res: Response;
  try {
    res = await fetch(uri, {
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch {
    return { ok: false, reason: "network_error" } satisfies CalendlyFetchResult;
  }
  if (res.status === 401 || res.status === 403) {
    return { ok: false, reason: "forbidden", status: res.status } satisfies CalendlyFetchResult;
  }
  if (res.status === 404) {
    return { ok: false, reason: "not_found", status: res.status } satisfies CalendlyFetchResult;
  }
  if (!res.ok) {
    return { ok: false, reason: "http_error", status: res.status } satisfies CalendlyFetchResult;
  }
  try {
    return (await res.json()) as unknown;
  } catch {
    return { ok: false, reason: "http_error", status: res.status } satisfies CalendlyFetchResult;
  }
}

function isFailure(v: unknown): v is Extract<CalendlyFetchResult, { ok: false }> {
  return typeof v === "object" && v !== null && (v as { ok?: unknown }).ok === false;
}

/**
 * Résout `inviteeUri` (et, si fournie, `eventUri`) contre l'API Calendly.
 *
 * L'invitee porte le contact ; l'event porte l'horaire, le lieu et le nom de
 * l'event-type. `eventUri` est optionnelle : sans elle on renvoie ce que
 * l'invitee sait, plutôt que rien.
 */
export async function fetchCalendlyInvitee(
  inviteeUri: string | null | undefined,
  eventUri?: string | null,
): Promise<CalendlyFetchResult> {
  const token = process.env.CALENDLY_API_TOKEN?.trim();
  if (!token) return { ok: false, reason: "not_configured" };
  if (!inviteeUri || !isValidCalendlyUri(inviteeUri)) return { ok: false, reason: "bad_uri" };

  const inviteeRes = await calendlyGet(inviteeUri, token);
  if (isFailure(inviteeRes)) return inviteeRes;

  const invitee = ((inviteeRes as { resource?: unknown }).resource ?? {}) as Record<
    string,
    unknown
  >;

  // L'event est optionnel : son échec ne doit pas annuler les données invitee.
  let event: Record<string, unknown> = {};
  if (eventUri && isValidCalendlyUri(eventUri)) {
    const eventRes = await calendlyGet(eventUri, token);
    if (!isFailure(eventRes)) {
      event = ((eventRes as { resource?: unknown }).resource ?? {}) as Record<string, unknown>;
    }
  }

  // `location` est tantôt une string, tantôt un objet { type, location, join_url }.
  //
  // 🔴 LE REPLI `JSON.stringify` A ÉTÉ RETIRÉ LE 2026-09-01.
  //
  // Il existait pour « ne rien perdre ». Ce qu'il produisait, en réalité, c'est
  // une chaîne comme `{"type":"google_conference","status":"processing"}` posée
  // dans la colonne `location` — puis recopiée telle quelle dans l'e-mail du
  // prospect, qui lisait : « Nous nous retrouvons en visioconférence :
  // {"type":"google_conference"…} ».
  //
  // Le cas n'est pas théorique : Calendly crée la conférence de façon
  // ASYNCHRONE. Entre la réservation et la création du lien, le lieu porte
  // `status: "processing"` et n'a pas encore de `join_url`. La capture arrive
  // dans cette fenêtre à chaque fois qu'elle est rapide — et elle l'est : le
  // webhook livre en 2 secondes (mesuré le 2026-09-01).
  //
  // 🔑 `null` EST LA BONNE RÉPONSE, ET PAS SEULEMENT LA MOINS MAUVAISE. La
  // colonne se remplit par `setIfEmpty`, qui n'écrit que sur `null` : rendre
  // `null` laisse donc la place, et `refreshUpcomingCalendlyEvents` — qui
  // rappelle `enrich` toutes les 10 minutes sur les rendez-vous à venir —
  // posera le vrai lien dès que Calendly l'aura créé. Une chaîne JSON, elle,
  // remplissait la colonne et **interdisait définitivement** cette correction.
  const locationRaw = event["location"];
  const location =
    typeof locationRaw === "string"
      ? locationRaw.slice(0, 500)
      : typeof locationRaw === "object" && locationRaw !== null
        ? (stringOrNull((locationRaw as Record<string, unknown>)["join_url"], 500) ??
          stringOrNull((locationRaw as Record<string, unknown>)["location"], 500))
        : null;

  return {
    ok: true,
    data: {
      // Prénom + nom (types à deux champs), sinon `name` : `nomDeLInvite` (audit PR 3285).
      inviteeName: stringOrNull(nomDeLInvite(invitee), 255),
      inviteeEmail: stringOrNull(invitee["email"], 255),
      inviteePhone: extractPhone(
        invitee["questions_and_answers"],
        invitee["text_reminder_number"],
        event["location"],
      ),
      startTime: parseDate(event["start_time"]),
      endTime: parseDate(event["end_time"]),
      timezone: stringOrNull(invitee["timezone"], 80),
      location,
      calendlyStatus: stringOrNull(invitee["status"] ?? event["status"], 40),
      // `no_show` est `null` tant que personne n'a rien déclaré ; c'est un objet
      // `{ uri, created_at }` une fois l'absence marquée. On ne garde que le
      // booléen : l'URI ne sert qu'à ANNULER la déclaration côté Calendly, ce
      // que le site ne fait pas.
      noShow: Boolean(invitee["no_show"]),
      cancelUrl: stringOrNull(invitee["cancel_url"], 500),
      rescheduleUrl: stringOrNull(invitee["reschedule_url"], 500),
      eventTypeName: stringOrNull(event["name"], 255),
      answersText: extractAnswersText(invitee["questions_and_answers"]),
      cancellation: lireAnnulation(invitee["cancellation"]),
      raw: { invitee, event },
    },
  };
}

/** `invitee.cancellation` → motif, auteur et type d'auteur ; `null` sans annulation. */
function lireAnnulation(brut: unknown): AnnulationCalendly | null {
  if (!brut || typeof brut !== "object") return null;
  const c = brut as Record<string, unknown>;
  return {
    reason: stringOrNull(c["reason"], 2000),
    canceledBy: stringOrNull(c["canceled_by"], 255),
    cancelerType: stringOrNull(c["canceler_type"], 40),
  };
}

export { CALENDLY_API_BASE };
