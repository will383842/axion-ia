// CLIENT ZOHO MAIL — LECTURE SEULE (2026-09-27).
//
// Sert à UNE chose : relever, dans la boîte de réception contact@axion-ia.com,
// les réponses des candidats apporteurs à leur invitation
// (`features/commercial-application/reponses-entrantes-apporteur.ts`).
//
// ── Ce qu'il lit, et rien de plus ─────────────────────────────────────────
//   · la liste des messages de la boîte de réception : expéditeur, date, objet,
//     et le RÉSUMÉ que Zoho calcule du corps (`summary`, quelques phrases) ;
//   · les en-têtes d'un message, seulement pour un expéditeur reconnu : ils
//     disent si c'est une réponse automatique, et portent le `Message-ID`.
// Jamais une pièce jointe : aucune route de ce client n'y mène.
//
// ── Depuis le lot L5b (2026-12) : le CONTENU d'un message, à la demande ───
// `lireContenu` lit le corps d'UN message (route « contenu », `ZohoMail.messages.READ` — la portée
// déjà déclarée) pour le relevé des réponses des contacts, qui garde le texte entier, chiffré.
// Le client ne l'appelle jamais de lui-même : seul le relevé, pour une réponse qu'il retient.
// `listerMessagesIndesirables` lit le dossier « Spam » (lecture seule, rien n'est déplacé).
//
// ── Accès : OAuth2 par jeton de rafraîchissement (client « Self Client ») ──
// Portées minimales : `ZohoMail.accounts.READ` (découvrir le compte si
// `ZOHO_MAIL_ACCOUNT_ID` est absent), `ZohoMail.folders.READ` (trouver la
// boîte de réception), `ZohoMail.messages.READ` (liste et en-têtes).
//
// ── Sans configuration : INERTE ───────────────────────────────────────────
// `lireConfigZohoMail` rend `null` si une des trois variables obligatoires
// manque : l'appelant ne fait rien (et le dit une fois). Aucune variable n'est
// exigée au build ni au démarrage.
//
// ⚠️ Tourne dans le WORKER (tsx, hors Next) : ni `server-only`, ni Sentry Next,
// ni `@/env` — `process.env` est lu directement, comme le fait
// `relances-invitation-apporteur.ts` pour `CALENDLY_APPORTEUR_URL`.

import { normaliserEntetes, type Entetes } from "@/lib/commercial-application/reponse-entrante";
import { mentionneLaSonde } from "@/server/email/sonde-livraison-adresse";

/** Centres de données Zoho acceptés — `accounts.zoho.<dc>` / `mail.zoho.<dc>`. */
const DC_ACCEPTES = new Set(["eu", "com", "in", "com.au", "jp", "ca", "sa", "uk", "com.cn"]);

export interface ConfigZohoMail {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly refreshToken: string;
  /** Compte à lire ; `null` = découvert par l'API (premier compte du jeton). */
  readonly accountId: string | null;
  /** Centre de données : `eu` par défaut. */
  readonly dc: string;
}

/** La configuration, ou `null` si une variable obligatoire manque (module inerte). */
export function lireConfigZohoMail(
  env: Readonly<Record<string, string | undefined>> = process.env,
): ConfigZohoMail | null {
  const lire = (k: string) => {
    const v = env[k]?.trim();
    return v ? v : null;
  };
  const clientId = lire("ZOHO_MAIL_CLIENT_ID");
  const clientSecret = lire("ZOHO_MAIL_CLIENT_SECRET");
  const refreshToken = lire("ZOHO_MAIL_REFRESH_TOKEN");
  if (!clientId || !clientSecret || !refreshToken) return null;
  const dc = (lire("ZOHO_MAIL_DC") ?? "eu").toLowerCase();
  if (!DC_ACCEPTES.has(dc)) {
    console.warn(`[zoho-mail] ZOHO_MAIL_DC « ${dc} » inconnu : le relevé reste inerte.`);
    return null;
  }
  return { clientId, clientSecret, refreshToken, accountId: lire("ZOHO_MAIL_ACCOUNT_ID"), dc };
}

/** Un message de la boîte de réception, réduit à ce que le relevé utilise. */
export interface MessageZoho {
  readonly messageId: string;
  readonly folderId: string;
  /** Adresse de l'expéditeur telle que Zoho la donne (`fromAddress`). */
  readonly fromAddress: string;
  readonly subject: string;
  /** Résumé du corps calculé par Zoho — quelques phrases, jamais le corps entier. */
  readonly summary: string;
  readonly receivedAt: Date;
  /** La liste dit que le message porte au moins une pièce jointe (Zoho ne donne pas le nombre ici). */
  readonly aPieceJointe?: true;
  /**
   * Destinataires « À » tels que Zoho les donne (`toAddress`). Toujours présents pour le dossier
   * « Envoyés » ; pour la réception et le Spam, seulement si Zoho les donne (e-mails non rangés).
   */
  readonly toAddress?: string;
  /** Destinataires en copie (`ccAddress`). Les copies cachées ne sont jamais données par la liste. */
  readonly ccAddress?: string;
  /** Nom affiché de l'expéditeur (`sender`), réception et Spam, si Zoho le donne. */
  readonly sender?: string;
  /** Compte lu (`accountId`) — dossier « Envoyés » (2026-12). */
  readonly accountId?: string;
}

export interface ResultatListe {
  readonly messages: readonly MessageZoho[];
  /** `false` : le plafond de pages a été atteint avant de remonter jusqu'à `depuis`. */
  readonly complet: boolean;
}

export interface ClientZohoMail {
  /**
   * Messages de la boîte de réception reçus à partir de `depuis`, du plus récent au plus ancien.
   * Avec `{ plusAnciensDabord: true }` (L5b3, boîtes denses) : toute la fenêtre est lue, rendue du plus
   * ANCIEN au plus récent et coupée aux `MESSAGES_MAX_ENVOYES` plus anciens (`complet: false` si elle
   * en contient davantage) : le relevé peut avancer son curseur jusqu'au plus récent message rendu.
   */
  listerMessagesRecus(
    depuis: Date,
    options?: { readonly plusAnciensDabord?: boolean },
  ): Promise<ResultatListe>;
  /** En-têtes d'un message, noms en minuscules. */
  lireEntetes(folderId: string, messageId: string): Promise<Entetes>;
}

/**
 * Le client avec la lecture du dossier « Envoyés » (2026-12). Interface SÉPARÉE : les doublures des
 * relevés de la boîte de réception n'ont pas à connaître une méthode qu'elles n'appellent pas.
 */
export interface ClientZohoMailEnvoyes extends ClientZohoMail {
  /**
   * Messages du dossier « Envoyés » partis à partir de `depuis` (2026-12, e-mails écrits à la
   * main), RENDUS du plus ancien au plus récent, au plus `MESSAGES_MAX_ENVOYES` ; `complet: false` si la fenêtre en
   * contient davantage (les plus anciens sont rendus, la suite au passage suivant). LECTURE SEULE.
   */
  listerMessagesEnvoyes(depuis: Date): Promise<ResultatListe>;
}

/**
 * Le client avec la lecture du contenu et du dossier « Spam » (lot L5b, 2026-12). Interface SÉPARÉE,
 * comme `ClientZohoMailEnvoyes` : les doublures des autres relevés n'ont pas à les connaître.
 */
export interface ClientZohoMailContact extends ClientZohoMail {
  /** Le CORPS d'un message, en HTML tel que Zoho le donne. Lève `ErreurZohoMail` (statut 401/403/404 : route ou portée refusée). */
  lireContenu(folderId: string, messageId: string): Promise<string>;
  /**
   * Messages du dossier « Spam » reçus à partir de `depuis`. Un compte sans dossier « Spam » rend une liste
   * vide. LECTURE SEULE. `plusAnciensDabord` : comme pour `listerMessagesRecus`.
   */
  listerMessagesIndesirables(
    depuis: Date,
    options?: { readonly plusAnciensDabord?: boolean },
  ): Promise<ResultatListe>;
}

export class ErreurZohoMail extends Error {
  constructor(
    message: string,
    readonly statut: number | null,
  ) {
    super(message);
    this.name = "ErreurZohoMail";
  }
}

type Fetch = typeof fetch;

const TAILLE_PAGE = 200; // maximum accepté par l'API
const PAGES_MAX = 10;
/**
 * Dossier « Envoyés » : la liste (légère : en-têtes de liste seulement) est lue PAGE APRÈS PAGE,
 * du plus récent au plus ancien, JUSQU'À ÉPUISEMENT de la fenêtre (arrêt à `depuis` ou à la
 * dernière page). Le résultat est ensuite RANGÉ du plus ancien au plus récent et coupé aux
 * `MESSAGES_MAX_ENVOYES` plus anciens ; le passage avance alors son curseur jusqu'au plus récent
 * message rendu, et le passage suivant repart de là. Comme la fenêtre est lue en entier AVANT la
 * coupe, ce sont bien les plus anciens qui sont rendus, quelle que soit la densité de la fenêtre.
 *
 * La pagination se fait par DÉCALAGE (`start`) : un message supprimé pendant la lecture décale les
 * rangs d'un cran et ferait passer un message entre deux pages. Chaque page chevauche donc la
 * précédente de `CHEVAUCHEMENT_PAGES` rangs (le pas est `TAILLE_PAGE - CHEVAUCHEMENT_PAGES`) et les
 * messages sont dédoublonnés par `messageId`. Un message n'est perdu que si plus de
 * `CHEVAUCHEMENT_PAGES` messages sont supprimés pendant la lecture d'UNE page ; sinon le passage
 * suivant (recouvrement de 2 h sur la date) le rattrape.
 *
 * `PAGES_MAX_ENVOYES` n'est qu'un garde-fou (95 000 messages) : l'atteindre LÈVE une erreur — le
 * passage échoue, son curseur n'avance pas — au lieu de rendre une fenêtre amputée de ses plus
 * anciens messages, que le curseur sauterait en silence.
 */
const PAGES_MAX_ENVOYES = 500;
const CHEVAUCHEMENT_PAGES = 10;
export const MESSAGES_MAX_ENVOYES = 2000;
const DELAI_MS = 15_000;

/**
 * Les identifiants Zoho dépassent 2^53 : lus comme NOMBRES par `JSON.parse`,
 * ils perdraient leurs derniers chiffres (1709887058769100001 → …100000) et
 * désigneraient un autre message. La liste les rend en chaînes, mais d'autres
 * routes en nombres : on les met entre guillemets AVANT d'analyser.
 */
function analyserJson(texte: string): unknown {
  return JSON.parse(
    texte.replace(/"(messageId|folderId|threadId|accountId)"\s*:\s*(\d{15,})/g, '"$1":"$2"'),
  );
}

function chaine(v: unknown): string {
  return typeof v === "string" ? v : typeof v === "number" ? String(v) : "";
}

export function creerClientZohoMail(
  config: ConfigZohoMail,
  fetchImpl: Fetch = fetch,
  /**
   * Lot L4e : la sonde de livraison (`sonde-livraison@`) est ÉCARTÉE de toutes les listes, donc de
   * tous les relevés. Seule la sonde elle-même demande `inclureSonde: true`, pour retrouver son message.
   */
  options: { readonly inclureSonde?: boolean } = {},
): ClientZohoMailEnvoyes & ClientZohoMailContact {
  const baseComptes = `https://accounts.zoho.${config.dc}`;
  const baseMail = `https://mail.zoho.${config.dc}`;
  let jeton: { valeur: string; expireA: number } | null = null;
  let compte: string | null = config.accountId;
  const dossiers = new Map<"inbox" | "sent" | "spam", string>();

  async function jetonAcces(): Promise<string> {
    if (jeton && jeton.expireA > Date.now() + 60_000) return jeton.valeur;
    const corps = new URLSearchParams({
      refresh_token: config.refreshToken,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      grant_type: "refresh_token",
    });
    const rep = await fetchImpl(`${baseComptes}/oauth/v2/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: corps.toString(),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const json = (await rep.json().catch(() => ({}))) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
    };
    // 🔑 Zoho répond 200 avec `{ "error": "invalid_code" }` à un jeton révoqué :
    // le statut HTTP seul ne suffit pas.
    if (!rep.ok || !json.access_token) {
      throw new ErreurZohoMail(
        `jeton d'accès refusé (${rep.status}${json.error ? `, ${json.error}` : ""})`,
        rep.status,
      );
    }
    jeton = {
      valeur: json.access_token,
      expireA: Date.now() + (json.expires_in ?? 3600) * 1000,
    };
    return jeton.valeur;
  }

  async function appeler(chemin: string, params?: Record<string, string>): Promise<unknown> {
    const url = new URL(`${baseMail}${chemin}`);
    for (const [k, v] of Object.entries(params ?? {})) url.searchParams.set(k, v);
    const rep = await fetchImpl(url.toString(), {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: `Zoho-oauthtoken ${await jetonAcces()}`,
      },
      signal: AbortSignal.timeout(DELAI_MS),
    });
    const texte = await rep.text();
    if (!rep.ok) {
      throw new ErreurZohoMail(`GET ${chemin} → ${rep.status}`, rep.status);
    }
    const json = analyserJson(texte) as { data?: unknown };
    return json.data;
  }

  async function idCompte(): Promise<string> {
    if (compte) return compte;
    const data = await appeler("/api/accounts");
    const premier = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : null;
    const id = premier ? chaine(premier["accountId"]) : "";
    if (!id) throw new ErreurZohoMail("aucun compte Zoho Mail visible avec ce jeton", null);
    compte = id;
    return id;
  }

  async function idDossier(type: "inbox" | "sent" | "spam"): Promise<string> {
    const connu = dossiers.get(type);
    if (connu) return connu;
    const data = await appeler(`/api/accounts/${await idCompte()}/folders`);
    const liste = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
    const trouve = liste.find((d) => chaine(d["folderType"]).toLowerCase() === type);
    const id = trouve ? chaine(trouve["folderId"]) : "";
    if (!id) {
      if (type === "spam") return ""; // pas de dossier « Spam » : rien à lire, ce n'est pas une panne
      throw new ErreurZohoMail(
        type === "inbox" ? "boîte de réception introuvable" : "dossier des envoyés introuvable",
        null,
      );
    }
    dossiers.set(type, id);
    return id;
  }

  /** Boucle de pagination commune : du plus récent au plus ancien, arrêtée à `depuis`. */
  async function listerDossier(
    type: "inbox" | "sent" | "spam",
    depuis: Date,
    plusAnciensDabord = false,
  ): Promise<ResultatListe> {
    // Lecture « fenêtre entière puis coupe aux plus anciens » : Envoyés toujours, Réception et Spam à la demande.
    // LIMITE : au-delà de PAGES_MAX_ENVOYES pages (~95 000 messages dans la fenêtre), l'appel LÈVE « trop
    // dense » ; l'appelant doit s'abandonner (curseur figé) plutôt que sauter des messages.
    const fenetreEntiere = type === "sent" || plusAnciensDabord;
    const acc = await idCompte();
    const folderId = await idDossier(type);
    if (!folderId) return { messages: [], complet: true };
    const messages: MessageZoho[] = [];
    const vus = new Set<string>();
    const pas = fenetreEntiere ? TAILLE_PAGE - CHEVAUCHEMENT_PAGES : TAILLE_PAGE;
    const pagesMax = fenetreEntiere ? PAGES_MAX_ENVOYES : PAGES_MAX;
    const fin = (complet: boolean): ResultatListe => {
      if (!fenetreEntiere) return { messages, complet };
      // Du plus ancien au plus récent (tri stable), coupé aux plus anciens.
      const ranges = [...messages].sort((a, b) => a.receivedAt.getTime() - b.receivedAt.getTime());
      return ranges.length > MESSAGES_MAX_ENVOYES
        ? { messages: ranges.slice(0, MESSAGES_MAX_ENVOYES), complet: false }
        : { messages: ranges, complet };
    };
    for (let page = 0; page < pagesMax; page++) {
      const data = await appeler(`/api/accounts/${acc}/messages/view`, {
        folderId,
        start: String(page * pas + 1),
        limit: String(TAILLE_PAGE),
        sortBy: "date",
        sortorder: "false", // du plus récent au plus ancien
      });
      const lignes = Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
      for (const l of lignes) {
        // Un envoyé porte `sentDateInGMT` ; à défaut (et pour la réception) `receivedTime`.
        const brut =
          type === "sent"
            ? chaine(l["sentDateInGMT"]) || chaine(l["receivedTime"]) || chaine(l["receivedtime"])
            : chaine(l["receivedTime"]) || chaine(l["receivedtime"]);
        const recu = Number(brut);
        if (!Number.isFinite(recu) || recu <= 0) continue;
        if (recu < depuis.getTime()) return fin(true);
        const messageId = chaine(l["messageId"]);
        if (!messageId || vus.has(messageId)) continue;
        if (
          !options.inclureSonde &&
          mentionneLaSonde(chaine(l["fromAddress"]), chaine(l["toAddress"]), chaine(l["ccAddress"]))
        ) {
          continue;
        }
        vus.add(messageId);
        messages.push({
          messageId,
          folderId: chaine(l["folderId"]) || folderId,
          fromAddress: chaine(l["fromAddress"]),
          subject: chaine(l["subject"]),
          summary: chaine(l["summary"]),
          receivedAt: new Date(recu),
          ...(["1", "true"].includes(chaine(l["hasAttachment"]).toLowerCase())
            ? { aPieceJointe: true as const }
            : {}),
          ...(type === "sent"
            ? {
                toAddress: chaine(l["toAddress"]),
                ccAddress: chaine(l["ccAddress"]),
                accountId: acc,
              }
            : {
                ...(chaine(l["toAddress"]) ? { toAddress: chaine(l["toAddress"]) } : {}),
                ...(chaine(l["ccAddress"]) ? { ccAddress: chaine(l["ccAddress"]) } : {}),
                ...(chaine(l["sender"]) ? { sender: chaine(l["sender"]) } : {}),
              }),
        });
      }
      if (lignes.length < TAILLE_PAGE) return fin(true);
    }
    if (fenetreEntiere) {
      throw new ErreurZohoMail(
        `dossier ${{ sent: "des envoyés", inbox: "de réception", spam: "Spam" }[type]} : fenêtre trop dense pour être lue en entier`,
        null,
      );
    }
    return fin(false);
  }

  return {
    listerMessagesRecus: (depuis: Date, options?: { readonly plusAnciensDabord?: boolean }) =>
      listerDossier("inbox", depuis, options?.plusAnciensDabord === true),
    listerMessagesEnvoyes: (depuis: Date) => listerDossier("sent", depuis),
    listerMessagesIndesirables: (
      depuis: Date,
      options?: { readonly plusAnciensDabord?: boolean },
    ) => listerDossier("spam", depuis, options?.plusAnciensDabord === true),

    async lireContenu(folderId: string, messageId: string): Promise<string> {
      const acc = await idCompte();
      const data = (await appeler(
        `/api/accounts/${acc}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/content`,
        { includeBlockContent: "false" },
      )) as { content?: unknown } | undefined;
      return chaine(data?.content);
    },

    async lireEntetes(folderId: string, messageId: string): Promise<Entetes> {
      const acc = await idCompte();
      const data = (await appeler(
        `/api/accounts/${acc}/folders/${encodeURIComponent(folderId)}/messages/${encodeURIComponent(messageId)}/header`,
        { raw: "false" },
      )) as { headerContent?: unknown } | undefined;
      return normaliserEntetes(data?.headerContent);
    },
  };
}
