// Sentry PII scrubber — RGPD Art. 32.
//
// Audit E2E 2026-05-11 (P0-CONF-06) : les 3 configs Sentry n'avaient ni
// `sendDefaultPii: false` ni `beforeSend`. Conséquence : IP, cookies, headers
// Authorization, query strings avec tokens, et breadcrumbs `console.log`
// remontaient vers Sentry SaaS par défaut.
//
// Partagé entre `sentry.server.config.ts`, `sentry.edge.config.ts`,
// `instrumentation-client.ts`. Pas d'import Node-only — Edge-compatible.

import type { ErrorEvent, EventHint, NodeOptions } from "@sentry/nextjs";

import { masquerDonneesSensibles } from "../security/masquage-donnees-sensibles";
import { viderRequeteDesDocuments } from "./sentry-documents-projet";

/**
 * Type de l'événement de transaction, DÉRIVÉ de l'option Sentry elle-même.
 *
 * `@sentry/nextjs` ne réexporte pas `TransactionEvent`, et l'importer depuis
 * `@sentry/core` reviendrait à dépendre d'un paquet transitif. Le dériver garde
 * la signature exacte, quelle que soit la version.
 */
type TransactionEvent = Parameters<NonNullable<NodeOptions["beforeSendTransaction"]>>[0];

const EMAIL_RE = /[\w.+-]+@[\w-]+\.[\w.-]+/g;
const IPV4_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b/g;
const PHONE_RE = /\+?\d[\d\s().-]{8,}\d/g;
const HEX_TOKEN_RE = /\b[a-f0-9]{32,}\b/gi;
const JWT_RE = /eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g;
/**
 * Jeton maison `<payload>.<signature>` en base64url (`magic-token.ts`).
 *
 * 🔴 Il échappait aux DEUX filtres précédents : il n'est pas hexadécimal
 * (`HEX_TOKEN_RE`) et n'a que deux segments, pas trois (`JWT_RE`). Un jeton
 * d'émargement reste valable jusqu'à la fin de session + 48 h : le laisser
 * partir chez Sentry, c'est offrir à un sous-traitant hors UE la capacité de
 * signer une feuille de présence à la place d'un stagiaire.
 *
 * Les bornes exigent au moins 20 caractères par segment pour ne pas mordre sur
 * du texte ordinaire contenant un point.
 */
const MAGIC_TOKEN_RE = /\b[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{20,}\b/g;

const SENSITIVE_HEADER_KEYS = new Set([
  "authorization",
  "cookie",
  "set-cookie",
  "x-csrf-token",
  "x-auth-token",
  "x-api-key",
  "proxy-authorization",
]);

const SENSITIVE_QUERY_KEYS = new Set(["token", "auth", "key", "secret", "code", "pwd", "password"]);

/**
 * Nettoie `contexts.trace.data`, où Sentry range les attributs de span.
 *
 * 🔴 `@sentry/nextjs` y recopie `http.target` — le CHEMIN BRUT de la requête,
 * jeton compris. La docstring de ce module annonçait `contexts` comme nettoyé ;
 * il ne l'était ni dans les erreurs, ni dans les transactions. Le jeton partait
 * donc chez Sentry malgré le nettoyage de `request.url`.
 */
function nettoyerContexts(event: { contexts?: Record<string, unknown> | undefined }): void {
  const trace = event.contexts?.["trace"] as { data?: Record<string, unknown> } | undefined;
  if (trace?.data !== undefined) {
    trace.data = redactRecord(trace.data) ?? {};
  }
  // `nextjs.request_path` (posé par `captureRequestError`) est aussi le chemin brut.
  const next = event.contexts?.["nextjs"] as Record<string, unknown> | undefined;
  if (next !== undefined && event.contexts) {
    event.contexts["nextjs"] = redactRecord(next) ?? {};
  }
}

/** Source citée par une pile d'appels : ce n'est jamais un lien à masquer. */
const CLES_DE_SOURCE = new Set(["module", "context_line", "pre_context", "post_context"]);
/** `features/booking/actions.ts` est un fichier, pas un lien `/booking/<…>`. */
const FICHIER_SOURCE = /\.[cm]?[jt]sx?(?::\d+)*$/;
/** État du routeur, sous tous ses noms (en-tête ou attribut de mesure) : retiré, jamais masqué. */
const ETAT_DU_ROUTEUR = /next[-_]router[-_]state[-_]tree$/i;

/** Copie d'une valeur où chaque texte, à toute profondeur, a ses segments de lien masqués. */
function masquerLiensEnProfondeur(valeur: unknown, cle = "", profondeur = 0): unknown {
  if (CLES_DE_SOURCE.has(cle)) return valeur;
  if (typeof valeur === "string") {
    // `code_file` doit rester égal au nom de la pile : la carte de sources est associée par ce nom.
    const nomDeFichier = cle === "filename" || cle === "abs_path" || cle === "code_file";
    if (nomDeFichier && FICHIER_SOURCE.test(valeur)) return valeur;
    return masquerSegmentsSensibles(valeur);
  }
  if (profondeur > 12 || valeur === null || typeof valeur !== "object") return valeur;
  if (Array.isArray(valeur)) {
    return valeur.map((v) => masquerLiensEnProfondeur(v, cle, profondeur + 1));
  }
  const proto = Object.getPrototypeOf(valeur) as unknown;
  if (proto !== Object.prototype && proto !== null) return valeur;
  return Object.fromEntries(
    Object.entries(valeur)
      .filter(([k]) => !ETAT_DU_ROUTEUR.test(k))
      .map(([k, v]) => [k, masquerLiensEnProfondeur(v, k, profondeur + 1)]),
  );
}

/**
 * Dernière passe, sur l'évènement ENTIER : un lien personnel peut se trouver dans n'importe quel
 * champ. Elle n'applique que les motifs de route, qui ne touchent ni les identifiants de trace ni
 * les dates. `sdkProcessingMetadata` (interne au SDK) n'est pas parcouru ; seul son contexte
 * d'échantillonnage part, dans l'en-tête.
 *
 * L'état du routeur est retiré partout : il recopie, encodés, les segments et paramètres de la page.
 */
function nettoyerLiens(event: object): void {
  const cible = event as Record<string, unknown>;
  for (const [k, v] of Object.entries(cible)) {
    if (k !== "sdkProcessingMetadata") cible[k] = masquerLiensEnProfondeur(v);
  }
}

/**
 * Routes dont un SEGMENT de chemin est un secret.
 *
 * Une liste explicite plutôt qu'une heuristique : se tromper ici, c'est soit
 * exporter un jeton valide, soit rendre les URL illisibles au débogage.
 */
const SEGMENTS_SECRETS: ReadonlyArray<RegExp> = [
  // Documents du projet (ADR 0063) : `/document/<uuid>/<jeton>` — le jeton
  // (HMAC base64url, 43 caractères) ouvre la page envoyée au client ; il échappe
  // à `HEX_TOKEN_RE` et `JWT_RE`. L'identifiant reste lisible, le jeton est masqué.
  /(\/document\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  /(\/portail\/emarger\/)[^/?#\s"']+/gi,
  // Confirmation de présence (QNC NC6) : `/portail/presence/<jeton>` — le jeton désigne une inscription.
  /(\/portail\/presence\/)[^/?#\s"']+/gi,
  /(\/booking\/)[^/?#\s"']+/gi,
  /(\/verifier-attestation\/)[^/?#\s"']+/gi,
  /(\/portail\/acces\/)[^/?#\s"']+/gi,
  // Espace client entreprise (ADR 0086) : `/espace-client/acces/<jeton>`.
  /(\/espace-client\/acces\/)[^/?#\s"']+/gi,
  // Questionnaire de cadrage en ligne (2026-10-01) : `/questionnaire/<uuid>/<jeton>`.
  // Le jeton (HMAC base64url, 43 caractères) échappe à `HEX_TOKEN_RE` et à
  // `MAGIC_TOKEN_RE` ; il permet de répondre à la place du client. L'identifiant
  // reste lisible (débogage), le jeton seul est masqué.
  /(\/questionnaire\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Dossier en ligne d'un apporteur (2026-10-05) : `/apporteur/dossier/<uuid>/<jeton>`.
  /(\/apporteur\/dossier\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Liens de CONFIRMATION et d'OPPOSITION d'un changement d'IBAN (plan apporteurs-changement-iban, lot 3) :
  // `/apporteur/dossier/compte/<idDemande>/<signature>`. La signature autorise à confirmer ou à bloquer ;
  // elle n'est pas couverte par le motif ci-dessus (le segment `compte` n'est pas un identifiant).
  /(\/apporteur\/dossier\/compte\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Liens de CONFIRMATION et d'OPPOSITION d'un changement d'adresse e-mail (lot 3) :
  // `/apporteur/dossier/email/<idDemande>/<signature>`. Même risque que ci-dessus, segment `email`.
  /(\/apporteur\/dossier\/email\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Lien de la DEMANDE DE CONTRAT (e-mail « après notre échange ») :
  // `/apporteur/dossier/demande-contrat/<idFiche>/<signature>`. La signature autorise à enregistrer la demande.
  /(\/apporteur\/dossier\/demande-contrat\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Page publique de signature (S6b) : `/portail/signer/<jeton>`.
  /(\/portail\/signer\/)[^/?#\s"']+/gi,
  // Documents d'un devis : `/portail/documents/<jeton>`, même jeton que la page de signature.
  /(\/portail\/documents\/)[^/?#\s"']+/gi,
  // Les deux mêmes, adresse encodée une ou plusieurs fois (`?suite=%2Fportail%2Fsigner%2F<jeton>`).
  /(%(?:25)*2Fportail%(?:25)*2F(?:signer|documents)%(?:25)*2F)[^/?#\s"']+/gi,
  // Dossier en ligne d'un formateur indépendant (lot L5) : `/formateur/dossier/<uuid>/<jeton>`.
  /(\/formateur\/dossier\/[0-9a-fA-F-]{36}\/)[^/?#\s"']+/gi,
  // Liens à jeton de l'équipe (questionnaire, retrait) : jeton base64url de 43 caractères.
  /(\/equipe\/(?:questionnaire|retrait)\/)[^/?#\s"']+/gi,
  // Autres liens personnels du site : enquête stagiaire, connexion et mission formateur, connexion à
  // l'espace ressources, avis, questionnaire préalable et rappels, suivi de financement.
  /(\/portail\/enquete\/)[^/?#\s"']+/gi,
  /(\/espace-(?:formateur|ressources)\/(?:connexion|mission)\/)[^/?#\s"']+/gi,
  /(\/avis\/(?:donner|collaborateur)\/[^/?#\s"']+\/)[^/?#\s"']+/gi,
  /(\/questionnaire\/(?:preaudit|rappels)\/[^/?#\s"']+\/)[^/?#\s"']+/gi,
  /(\/api\/questionnaire-preaudit\/[^/?#\s"']+\/)[^/?#\s"']+/gi,
  /(\/api\/equipe\/photo\/)[^/?#\s"']+/gi,
  /(\/api\/qualiopi\/suivi-opco\/)[^/?#\s"']+/gi,
  // Lien « Recevoir le guide » (`?j=<jeton signé>`) et téléchargement du guide (`?t=<jeton>`) :
  // le jeton vit dans la QUERY, sous n'importe quel chemin (y compris les 307 / redirections).
  // Même règle pour `?r=`, `?s=`, `?m=`, `?apercu=`, `?token=`, `?jeton=` et `?email=`.
  // `?presente-par=` porte le code personnel d'un apporteur, qui ouvre aussi la page de sa carte.
  /((?:^|[?&])(?:j|t|r|s|m|token|jeton|apercu|email|presente-par)=)[^&#\s"']+/g,
];

/** Remplace le segment secret de ces routes par `[TOKEN]`, en gardant la route lisible. */
function masquerSegmentsSensibles(url: string): string {
  let out = url;
  for (const re of SEGMENTS_SECRETS) out = out.replace(re, "$1[TOKEN]");
  return out;
}

function redactString(input: unknown): unknown {
  if (typeof input !== "string") return input;
  const texte = masquerSegmentsSensibles(input)
    // Jeton de bot Telegram dans l'URL `https://api.telegram.org/bot<id>:<secret>/<méthode>`
    // (breadcrumbs et spans de `fetch`) : en premier, avant les autres motifs.
    .replace(/\/bot\d+:[A-Za-z0-9_-]+/g, "/bot[REDACTED]")
    .replace(JWT_RE, "[JWT]")
    .replace(MAGIC_TOKEN_RE, "[TOKEN]")
    .replace(EMAIL_RE, "[EMAIL]")
    .replace(IPV4_RE, "[IP]")
    .replace(PHONE_RE, "[PHONE]")
    .replace(HEX_TOKEN_RE, "[TOKEN]");
  // Sur un texte, `masquerDonneesSensibles` masque tout ce qui a la forme d'un IBAN.
  return masquerDonneesSensibles(texte);
}

/**
 * Routes PUBLIQUES dont la requête ENTIÈRE est un secret (2026-10-01, veto de
 * la relecture sécurité sur la PR 1258) : le questionnaire de cadrage en ligne
 * (`/questionnaire/<id>/<jeton>`) et, par prudence, le chantier voisin des
 * documents du projet (`/document/…`).
 * Et le dossier en ligne d'un apporteur (`/apporteur/dossier/…`, 2026-10-05) : son
 * corps de requête porte l'IBAN, le téléphone et les pièces déposées.
 * Et la page publique de signature (`/portail/signer/…`, S6b) : son corps porte le
 * code de signature à usage unique saisi par le signataire. De même pour le dossier en
 * ligne d'un formateur indépendant (`/formateur/dossier/…`, lot L5).
 *
 * Le SDK serveur capture par défaut le CORPS des requêtes entrantes
 * (`event.request.data`, ~10 Ko) malgré `sendDefaultPii: false`. Sur ces
 * routes, le corps du POST porte le jeton, les réponses du client et son nom ;
 * l'en-tête `Next-Router-State-Tree` porte encore le jeton, `Referer` aussi.
 * Le masquage par motif ne suffit pas (une réponse libre n'a pas de forme) :
 * on SUPPRIME, sans chercher à reconnaître.
 */
const ROUTE_A_REQUETE_SECRETE =
  /^(?:[A-Z]+\s+)?(?:https?:\/\/[^/]+)?(?:\/(?:fr|en))?\/(?:equipe\/(?:questionnaire|retrait)|questionnaire|document|apporteur\/dossier|portail\/(?:signer|documents|enquete|acces|emarger|presence)|formateur\/dossier|espace-formateur\/(?:connexion|mission)|espace-ressources\/connexion|espace-client\/acces|avis\/(?:donner|collaborateur)|api\/questionnaire-preaudit|api\/qualiopi\/suivi-opco|guide-reseau|api\/guide-ia\/telecharger)(?:\/|$|\?)/i;

/**
 * Routes de la CONSOLE dont la requête porte un IBAN en ENTRÉE (plan apporteurs-changement-iban, §2.2 point 12,
 * lot 3) : l'administrateur recopie l'IBAN lu sur le RIB pour le contrôle d'empreinte, et l'action le reçoit dans
 * le corps. Le préfixe d'administration est variable (`[adminPrefix]`) : le motif ne le suppose pas et vise le
 * segment `apporteurs/changements-de-compte`, où qu'il soit. Le corps, les cookies et la query sont SUPPRIMÉS.
 */
const ROUTE_CONSOLE_A_REQUETE_SECRETE =
  /^(?:[A-Z]+\s+)?(?:https?:\/\/[^/]+)?(?:\/[^/?#]+)*?\/apporteurs\/(?:[^/?#]+\/)?changements-de-compte(?:\/|$|\?|#)/i;

/** En-têtes retirés en entier sur ces routes (en minuscules). */
const ENTETES_RETIRES = new Set(["next-router-state-tree", "next-action", "referer", "cookie"]);

/** L'URL (ou le nom de transaction) vise-t-elle une route à requête secrète ? */
export function estRouteARequeteSecrete(url: unknown): boolean {
  return (
    typeof url === "string" &&
    (ROUTE_A_REQUETE_SECRETE.test(url) || ROUTE_CONSOLE_A_REQUETE_SECRETE.test(url))
  );
}

/**
 * Le prédicat de `httpIntegration({ ignoreIncomingRequestBody })` : le SDK ne
 * lit même pas le corps de ces requêtes (défense en profondeur ; le nettoyage
 * ci-dessous reste la garantie, il ne dépend pas de la version du SDK).
 */
export function corpsAIgnorer(url: string): boolean {
  try {
    return estRouteARequeteSecrete(new URL(url, "http://x").pathname);
  } catch {
    return estRouteARequeteSecrete(url);
  }
}

/** Purge la requête d'un événement visant une route à requête secrète. */
function purgerRequeteSecrete(event: {
  transaction?: string | undefined;
  request?: ErrorEvent["request"];
}): void {
  const req = event.request;
  if (!estRouteARequeteSecrete(req?.url) && !estRouteARequeteSecrete(event.transaction)) return;
  if (!req) return;
  delete req.data;
  delete req.cookies;
  delete req.query_string;
  if (typeof req.url === "string") req.url = req.url.split(/[?#]/)[0] ?? req.url;
  if (req.headers) {
    for (const k of Object.keys(req.headers)) {
      if (ENTETES_RETIRES.has(k.toLowerCase())) delete req.headers[k];
    }
  }
}

/**
 * Espace client entreprise (ADR 0086) : le cookie de session ouvre l'espace. Il est SUPPRIMÉ sur tous
 * ses chemins, avec ou sans préfixe de langue (`[locale]` : nom de transaction paramétré par Next),
 * pas seulement sur `/espace-client/acces/…`, dont la requête entière est déjà purgée ci-dessus.
 */
const ROUTE_SANS_COOKIE =
  /^(?:[A-Z]+\s+)?(?:https?:\/\/[^/]+)?(?:\/(?:[a-z]{2}|\[locale\]))?\/espace-client(?:[/?#]|$)/i;
/** Le SDK recopie aussi les cookies en attributs : `http.request.header.cookie.<nom>`. */
const ATTRIBUT_COOKIE = /^http\.(?:request|response)\.header\.(?:set[-_])?cookie(?:\.|$)/i;

/** Supprime les cookies d'un événement de l'espace client. À appeler AVANT tout masquage de la route. */
function supprimerCookiesEspaceClient(event: {
  transaction?: string | undefined;
  request?: ErrorEvent["request"];
  contexts?: Record<string, unknown> | undefined;
  spans?: unknown;
}): void {
  if (![event.request?.url, event.transaction].some((u) => u && ROUTE_SANS_COOKIE.test(u))) return;
  const retirer = (cible: object | undefined, estCookie: (cle: string) => boolean): void => {
    for (const cle of Object.keys(cible ?? {})) {
      if (estCookie(cle)) delete (cible as Record<string, unknown>)[cle];
    }
  };
  delete event.request?.cookies;
  retirer(event.request?.headers, (cle) => /^(?:set-)?cookie$/i.test(cle));
  const spans = Array.isArray(event.spans) ? (event.spans as Array<{ data?: object }>) : [];
  const trace = event.contexts?.["trace"] as { data?: object } | undefined;
  for (const porteur of [trace, ...spans])
    retirer(porteur?.data, (cle) => ATTRIBUT_COOKIE.test(cle));
}

function redactRecord(
  rec: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!rec) return rec;
  const out: Record<string, unknown> = {};
  // Même règle que le journal Qualiopi : IBAN / BIC / RIB, e-mail, téléphone et
  // adresse sont masqués par leur CLÉ, à toute profondeur — les motifs de
  // `redactString` ne voient que les valeurs texte du premier niveau.
  for (const [k, v] of Object.entries(masquerDonneesSensibles(rec))) {
    const kl = k.toLowerCase();
    if (SENSITIVE_HEADER_KEYS.has(kl) || SENSITIVE_QUERY_KEYS.has(kl)) {
      out[k] = "[REDACTED]";
    } else {
      out[k] = redactString(v);
    }
  }
  return out;
}

/**
 * `beforeSend` hook qui scrub email / IP / phone / JWT / hex tokens dans :
 *  - exception messages + stack frames (vars locales)
 *  - request headers / query / cookies
 *  - breadcrumbs (data + message)
 *  - user.email / user.ip_address / user.username
 *  - extra / tags / contexts
 *
 * Renvoie `null` pour drop l'event si on détecte un secret connu non-scrubable.
 */
export function piiScrubBeforeSend(event: ErrorEvent, _hint?: EventHint): ErrorEvent | null {
  // 1. user
  if (event.user) {
    delete event.user.email;
    delete event.user.ip_address;
    delete event.user.username;
  }

  // 2. request — d'abord la purge des routes à requête secrète (questionnaire en ligne).
  purgerRequeteSecrete(event);
  supprimerCookiesEspaceClient(event);
  if (event.request) {
    // ADR 0063 : ni corps, ni état du routeur, ni Referer pour les documents du projet.
    viderRequeteDesDocuments(event.request);
    // 🔴 L'URL n'était pas nettoyée, alors que nos jetons vivent dans le
    // CHEMIN, pas dans la query : `/portail/emarger/<payload>.<signature>`,
    // `/booking/<token>/cancel`. `redactString` seul ne suffit pas — un segment
    // de chemin n'a pas de clé à reconnaître — d'où le masquage structurel des
    // routes concernées, appliqué AVANT la passe générique.
    if (typeof event.request.url === "string") {
      event.request.url = redactString(masquerSegmentsSensibles(event.request.url)) as string;
    }
    event.request.headers = redactRecord(
      event.request.headers as Record<string, unknown>,
    ) as Record<string, string>;
    if (typeof event.request.query_string === "string") {
      event.request.query_string = redactString(event.request.query_string) as string;
    }
    event.request.cookies = redactRecord(
      event.request.cookies as Record<string, unknown>,
    ) as Record<string, string>;
    event.request.data =
      typeof event.request.data === "string"
        ? redactString(event.request.data)
        : redactRecord(event.request.data as Record<string, unknown>);
  }

  // 3. exception messages + values
  if (event.exception?.values) {
    for (const ex of event.exception.values) {
      if (ex.value) ex.value = redactString(ex.value) as string;
      if (ex.stacktrace?.frames) {
        for (const frame of ex.stacktrace.frames) {
          if (frame.vars) frame.vars = redactRecord(frame.vars) ?? {};
        }
      }
    }
  }

  // 4. breadcrumbs
  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((b) => {
      const next = { ...b };
      if (typeof b.message === "string") {
        next.message = redactString(b.message) as string;
      }
      const redactedData = redactRecord(b.data);
      if (redactedData !== undefined) {
        next.data = redactedData;
      }
      return next;
    });
  }

  // 5. extra + tags + contexts
  if (event.extra) event.extra = redactRecord(event.extra) ?? {};
  if (event.tags)
    event.tags = redactRecord(event.tags as Record<string, unknown>) as Record<string, string>;

  // 6. contexts — `contexts.trace.data` porte `http.target`, c'est-à-dire le
  // CHEMIN BRUT de la requête, jeton compris.
  nettoyerContexts(event);

  // Nom de transaction et messages : le chemin brut de la requête y figure.
  if (typeof event.transaction === "string") {
    event.transaction = redactString(event.transaction) as string;
  }
  if (typeof event.message === "string") event.message = redactString(event.message) as string;
  nettoyerLiens(event);

  // 7. server_name (peut contenir hostname interne)
  if (event.server_name) event.server_name = "[server]";

  return event;
}

/**
 * Même nettoyage, pour les TRANSACTIONS.
 *
 * 🔴 `beforeSend` ne couvre QUE les erreurs. Les transactions de performance
 * portent elles aussi `request.url` et un nom de transaction dérivé du chemin :
 * avec un échantillonnage actif, un jeton d'émargement partirait chez Sentry
 * sans qu'aucune erreur ne se soit produite.
 *
 * On ne nettoie ici que ce qui peut contenir un secret — l'URL, le nom de la
 * transaction et les données jointes. Toucher aux mesures de performance
 * n'aurait aucun intérêt et rendrait le traçage inutilisable.
 */
export function piiScrubBeforeSendTransaction(
  event: TransactionEvent,
  _hint?: EventHint,
): TransactionEvent | null {
  // Purge AVANT le masquage du nom : la détection lit la route d'origine.
  purgerRequeteSecrete(event);
  supprimerCookiesEspaceClient(event);
  if (typeof event.transaction === "string") {
    event.transaction = redactString(event.transaction) as string;
  }
  if (event.request) {
    viderRequeteDesDocuments(event.request); // ADR 0063
    if (typeof event.request.url === "string") {
      event.request.url = redactString(masquerSegmentsSensibles(event.request.url)) as string;
    }
    if (typeof event.request.query_string === "string") {
      event.request.query_string = redactString(event.request.query_string) as string;
    }
    // `exactOptionalPropertyTypes` : on n'affecte que si le nettoyage a produit
    // quelque chose, sinon on écraserait une clé absente par `undefined`.
    const entetes = redactRecord(event.request.headers as Record<string, unknown>);
    if (entetes !== undefined) event.request.headers = entetes as Record<string, string>;
    const cookies = redactRecord(event.request.cookies as Record<string, unknown>);
    if (cookies !== undefined) event.request.cookies = cookies as Record<string, string>;
  }
  if (event.extra) event.extra = redactRecord(event.extra) ?? {};
  // Spans : l'URL d'un `fetch` sortant (description, data) peut porter un jeton.
  if (Array.isArray(event.spans)) {
    for (const span of event.spans) {
      if (typeof span.description === "string") {
        span.description = redactString(span.description) as string;
      }
      const donnees = redactRecord(span.data as Record<string, unknown> | undefined);
      if (donnees !== undefined) span.data = donnees as typeof span.data;
    }
  }
  // Fil d'Ariane éventuel porté par la transaction.
  if (Array.isArray(event.breadcrumbs)) {
    event.breadcrumbs = event.breadcrumbs.map((b) => {
      const next = { ...b };
      if (typeof b.message === "string") next.message = redactString(b.message) as string;
      const d = redactRecord(b.data);
      if (d !== undefined) next.data = d;
      return next;
    });
  }
  nettoyerContexts(event);
  nettoyerLiens(event);
  return event;
}
