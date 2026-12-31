/**
 * Fact-check par Claude avec l'outil serveur `web_search` de l'API Messages (PR 5).
 *
 * Remplace la correction OpenAI et la vérification Perplexity pour les types activés
 * (`CONTENT_GEN_CLAUDE_TYPES`), derrière un drapeau dédié ÉTEINT par défaut
 * (`CONTENT_GEN_FACTCHECK_CLAUDE`). Règles de Will :
 *  - une affirmation NON vérifiée = article NON publié (relecture humaine) ;
 *  - erreur, plafond atteint, recherche indisponible = non publié aussi (fail-closed),
 *    JAMAIS un repli silencieux vers OpenAI ou Perplexity ;
 *  - les sources trouvées (URL) sont gardées avec l'article.
 *
 * Argent : le coût des recherches (10 $ / 1 000) ET des jetons (les résultats de recherche
 * comptent en entrée) est RÉSERVÉ dans le registre `cost_ledger` avant l'appel, par la même
 * porte que le texte (`assertPlafondsClaude` : plafonds jour/mois, réserve Qualiopi,
 * suspension, type autorisé), puis soldé au coût réel.
 *
 * Aucun appel réseau dans les tests : l'appel HTTP et le registre sont injectables.
 */

import { JobAnnuleError, leverSiExecutionAbandonnee } from "@/server/queue/lib/signal-job";
import { estAnnulationJob } from "../chaine/est-annulation-job";
import { appelerAvecCles, computeCost } from "../providers/anthropic";
import {
  estRefusFacturation,
  listerCles,
  masquerCles,
  type EnvCles,
} from "../providers/anthropic-keys";
import { assertPlafondsClaude, MODELES, type AccordBlogClaude } from "../providers/blog-claude";
import { solderReservation } from "../providers/blog-claude-ledger";
import { plafondVerificationActif } from "../providers/blog-claude-plafonds";
import type { GenerationRequest } from "../providers/IProvider";

const URL_API = "https://api.anthropic.com/v1/messages";
const VERSION_API = "2023-06-01";
/** Durée maximale d'un appel HTTP (par clé). */
export const DELAI_MS = 300_000;

/** Tarif public de l'outil `web_search` : 10 $ pour 1 000 recherches. */
export const PRIX_RECHERCHE_USD = 10 / 1000;
/** Recherches autorisées par appel (borne dure envoyée à l'API : `max_uses`). */
export const MAX_RECHERCHES = 5;
/** Affirmations vérifiées par appel ; au-delà, les autres restent NON vérifiées. */
export const MAX_AFFIRMATIONS = 12;
/**
 * Jetons d'entrée supposés par recherche (résultats renvoyés au modèle). Sert UNIQUEMENT à
 * dimensionner la réservation ; le solde final utilise l'usage réel rapporté par l'API.
 */
export const JETONS_ENTREE_PAR_RECHERCHE = 30_000;
export const MAX_TOKENS_SORTIE = 4000;
/**
 * Plafond de sortie d'un appel « dossier de preuves » / « vérification finale ». La sortie compte
 * les textes écrits entre les tours de recherche ET la réflexion : 4000 jetons ne suffisaient plus
 * (stop_reason `max_tokens`, coût perdu). Appel non diffusé : on reste sous la limite au-delà de
 * laquelle l'API exige le flux (streaming).
 */
export const MAX_TOKENS_SORTIE_BASE = 8000;
export const MAX_TOKENS_SORTIE_PAR_ELEMENT = 300;
/** Plafond dur, y compris à la reprise. Au-delà, le flux serait requis. */
export const MAX_TOKENS_SORTIE_REPRISE = 16_000;

/** Plafond de sortie proportionné au nombre d'éléments à rendre (preuves, phrases). */
export function plafondSortie(elements: number): number {
  const n = Number.isFinite(elements) && elements > 0 ? Math.floor(elements) : 0;
  return Math.min(
    MAX_TOKENS_SORTIE_REPRISE,
    MAX_TOKENS_SORTIE_BASE + MAX_TOKENS_SORTIE_PAR_ELEMENT * n,
  );
}

export type StatutAffirmation = "verifiee" | "refutee" | "non-verifiee";

export interface VerdictAffirmation {
  readonly affirmation: string;
  readonly statut: StatutAffirmation;
  /** URL de sources réellement renvoyées par la recherche pour cette affirmation. */
  readonly sources: ReadonlyArray<string>;
  readonly note: string;
}

export interface ResultatFactCheck {
  readonly verdicts: ReadonlyArray<VerdictAffirmation>;
  /** Toutes les sources (URL) trouvées par la recherche, à garder avec l'article. */
  readonly sources: ReadonlyArray<{ url: string; title: string }>;
  readonly recherches: number;
  readonly coutUsd: number;
  /**
   * Affirmations envoyées sans verdict exploitable (JSON illisible, id absent, statut inconnu) :
   * comptées « non-verifiee », mais signalées. Présent seulement si supérieur à 0.
   */
  readonly sansVerdict?: number;
}

/** Échec du fact-check : l'appelant doit traiter l'article comme NON vérifié. */
export class FactCheckClaudeError extends Error {
  constructor(
    message: string,
    readonly code: "appel" | "reponse_invalide" | "plafond_ou_config" | "cle_absente",
    /** Statut HTTP d'origine (lu par la rotation de clés : 400/402 crédit, 401/403 clé). */
    readonly status?: number,
    /** Coût déjà engagé quand l'échec survient (réponse reçue et payée, ou réservation maximale). */
    readonly coutUsd?: number,
    /** Sous-cause courte (`usage_absent`, `pause_turn`, `max_tokens`…) : lisible dans la trace. */
    readonly detail?: string,
    /**
     * Part de `coutUsd` qui n'est qu'une réservation gardée par prudence après une erreur du serveur
     * (HTTP 5xx, 529) : au registre, mais jamais dans un compteur qui n'expire pas.
     */
    readonly reserveErreurServeurUsd?: number,
  ) {
    super(message);
    this.name = "FactCheckClaudeError";
  }

  /** En-tête `retry-after` de la réponse, en millisecondes (429 et 529). */
  reessayerApresMs?: number;
}

/** `retry-after` : secondes ou date HTTP. Absent ou illisible : `undefined`. */
export function lireRetryAfterMs(brut: string | null | undefined, maintenant = Date.now()) {
  if (!brut?.trim()) return undefined;
  const s = Number(brut);
  if (Number.isFinite(s)) return s >= 0 ? s * 1000 : undefined;
  const date = Date.parse(brut);
  return Number.isNaN(date) ? undefined : Math.max(0, date - maintenant);
}

/**
 * Refus HTTP rendus AVANT tout traitement : authentification, facturation, droits, ressource
 * absente, requête trop grosse, limite de débit. Ni 400 (il peut suivre une recherche déjà faite),
 * ni 408, 409, 5xx, 529 : le modèle a pu travailler, donc la facturation reste possible.
 */
const STATUTS_AVANT_TRAITEMENT: ReadonlySet<number> = new Set([401, 402, 403, 404, 413, 429]);

/** Vrai seulement si l'API n'a sûrement rien facturé. Au moindre doute : faux. */
export function rienDeFacture(err: unknown): boolean {
  // Rotation des clés : posé quand TOUTES les clés ont été refusées (crédit ou authentification).
  if ((err as { toutesEpuisees?: unknown } | null)?.toutesEpuisees === true) return true;
  if (!(err instanceof FactCheckClaudeError) || err.code !== "appel") return false;
  if (err.status === undefined) return false;
  // Crédit épuisé : l'API répond 400 avec un motif de facturation explicite.
  return (
    STATUTS_AVANT_TRAITEMENT.has(err.status) || (err.status === 400 && estRefusFacturation(err))
  );
}

/**
 * Appel en échec : décide de ce qui reste compté, puis rend l'erreur à lever.
 *  - arrêt après le délai : erreur relancée telle quelle ; solde à zéro si rien n'est parti ;
 *  - clé absente : aucune requête partie, solde à zéro (comme avant) ;
 *  - refus avant traitement, `CONTENU_PLAFOND_VERIFICATION_V1` allumé : solde à zéro ;
 *  - tout le reste (coupure, délai, 5xx…) : la réservation maximale est GARDÉE et c'est écrit au
 *    journal. Réglage allumé, l'erreur porte aussi ce montant. Éteint, elle ne le porte pas : des
 *    appelants l'ajoutent à des compteurs qui n'expirent pas (`file-maj-articles-io.ts`).
 * Le message est débarrassé de toute clé : il finit dans le journal, la base et la console.
 */
export async function solderAppelEchoue(
  err: unknown,
  accord: AccordBlogClaude,
  solder: typeof solderReservation,
  contexte: { readonly jobId: string; readonly role: string },
): Promise<FactCheckClaudeError> {
  if (estAnnulationJob(err)) {
    if ((err as JobAnnuleError).rienEnvoye) {
      await solder(accord.reservation.id, 0, { input: 0, output: 0 });
    }
    throw err;
  }
  const erreur =
    err instanceof FactCheckClaudeError
      ? err
      : new FactCheckClaudeError(
          `Appel Claude impossible : ${err instanceof Error ? err.message : String(err)}`,
          "appel",
        );
  erreur.message = masquerCles(erreur.message);
  if (typeof erreur.stack === "string") erreur.stack = masquerCles(erreur.stack);
  if (erreur.code === "cle_absente" || (plafondVerificationActif() && rienDeFacture(err))) {
    await solder(accord.reservation.id, 0, { input: 0, output: 0 });
    return erreur;
  }
  const garde = accord.coutReserveUsd;
  console.warn(
    JSON.stringify({
      event: "reservation_conservee",
      ...contexte,
      reservationId: accord.reservation.id,
      reserveUsd: garde ?? null,
      statut: erreur.status ?? null,
      raison: "coût réel inconnu",
    }),
  );
  if (!plafondVerificationActif()) return erreur;
  return new FactCheckClaudeError(
    `${erreur.message} (coût réel inconnu, ${garde === undefined ? "réservation maximale gardée" : `${garde.toFixed(2)} $ gardés`} au registre)`,
    erreur.code,
    erreur.status,
    erreur.coutUsd ?? garde,
    erreur.detail,
    erreur.coutUsd === undefined && (erreur.status ?? 0) >= 500 ? garde : undefined,
  );
}

// ── Forme minimale de la réponse Messages (non-streaming) ────────────────────

interface BlocReponse {
  readonly type: string;
  readonly text?: string;
  readonly content?: unknown;
  readonly citations?: ReadonlyArray<{ url?: string; title?: string }>;
  /** Nom de l'outil, sur les blocs `server_tool_use`. */
  readonly name?: string;
}
export interface ReponseMessages {
  readonly content: ReadonlyArray<BlocReponse>;
  readonly stop_reason?: string | null;
  readonly usage?: {
    readonly input_tokens?: number;
    readonly output_tokens?: number;
    readonly cache_read_input_tokens?: number | null;
    readonly cache_creation_input_tokens?: number | null;
    readonly server_tool_use?: {
      readonly web_search_requests?: number;
      readonly web_fetch_requests?: number;
    } | null;
  };
}

export type AppelMessages = (corps: Record<string, unknown>) => Promise<ReponseMessages>;

/**
 * Recherches facturées. L'API OMET `server_tool_use` quand le modèle n'a lancé aucune recherche
 * (il répond alors de mémoire) : ce n'est pas une réponse invalide. Compteur absent ⇒ on compte
 * les blocs `server_tool_use` de recherche réellement présents (0 s'il n'y en a pas).
 */
export function recherchesFacturees(reponse: ReponseMessages): number {
  const n = reponse.usage?.server_tool_use?.web_search_requests;
  if (typeof n === "number") return n;
  return reponse.content.filter((b) => b.type === "server_tool_use" && b.name === "web_search")
    .length;
}

/** Message d'erreur de l'API, borné et débarrassé de toute clé (jamais le corps brut). */
async function messageErreurApi(rep: Response): Promise<string> {
  try {
    const corps = (await rep.json()) as { error?: { message?: unknown } };
    const m = corps?.error?.message;
    if (typeof m === "string") return masquerCles(m).slice(0, 300);
  } catch {
    // corps illisible : le statut suffit
  }
  return "";
}

/**
 * Appel HTTP réel (jamais utilisé par les tests). Mêmes clés, même ordre, même état partagé
 * de mise à l'écart et mêmes alertes que la génération de texte (`appelerAvecCles`) : une clé
 * sans crédit (400/402) ou refusée (401/403) laisse la place à la suivante.
 */
export const appelerMessagesApi: AppelMessages = async (corps) => {
  const env = process.env as EnvCles;
  const utilisables = listerCles(env, "content_gen").filter((c) => !c.cle.includes("stub.invalid"));
  if (utilisables.length === 0) {
    throw new FactCheckClaudeError("Clé Anthropic absente", "cle_absente");
  }
  let envoye = false;
  return appelerAvecCles(async (cle) => {
    // Avant chaque clé : rien ne part après le délai maximal.
    leverSiExecutionAbandonnee();
    if (!cle || cle.includes("stub.invalid")) {
      throw new FactCheckClaudeError("Clé Anthropic absente", "cle_absente");
    }
    envoye = true;
    const rep = await fetch(URL_API, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": cle,
        "anthropic-version": VERSION_API,
      },
      body: JSON.stringify(corps),
      signal: AbortSignal.timeout(DELAI_MS),
    });
    if (!rep.ok) {
      const detail = await messageErreurApi(rep);
      const erreur = new FactCheckClaudeError(
        `API Anthropic : HTTP ${rep.status}${detail ? ` : ${detail}` : ""}`,
        "appel",
        rep.status,
      );
      const attente = lireRetryAfterMs(rep.headers?.get("retry-after"));
      if (attente !== undefined) erreur.reessayerApresMs = attente;
      throw erreur;
    }
    try {
      return (await rep.json()) as ReponseMessages;
    } catch (err) {
      // Coupure ou délai pendant la lecture : l'erreur d'origine suffit.
      if (!(err instanceof SyntaxError)) throw err;
      // Le message de l'analyseur recopie le début du corps : jamais repris. Coût inconnu.
      throw new FactCheckClaudeError("API Anthropic : réponse illisible", "appel");
    }
  }).catch((err: unknown) => {
    if (!envoye && estAnnulationJob(err)) (err as JobAnnuleError).rienEnvoye = true;
    throw err;
  });
};

export interface DependancesFactCheck {
  readonly appeler?: AppelMessages;
  readonly reserver?: (
    req: GenerationRequest,
    role: "court",
    maintenant: Date,
    fraisFixesUsd: number,
  ) => Promise<AccordBlogClaude>;
  readonly solder?: typeof solderReservation;
}

const SYSTEME = `Tu es un fact-checker rigoureux. Pour CHAQUE affirmation numérotée, utilise la recherche web puis réponds UNIQUEMENT par un tableau JSON :
[{"id": 1, "statut": "verifiee" | "refutee" | "non-verifiee", "sources": ["https://..."], "note": "une phrase"}]
Règles :
- "verifiee" : une source fiable et récente (≤ 3 ans) trouvée par la recherche confirme le chiffre ou le fait. Cite son URL exacte dans "sources".
- "refutee" : une source fiable contredit l'affirmation (donne la valeur correcte dans "note").
- "non-verifiee" : aucune source fiable trouvée, ambiguïté, ou doute. En cas de doute, choisis TOUJOURS "non-verifiee".
- Ne cite jamais une URL que la recherche n'a pas renvoyée. Aucune prose hors du tableau JSON.`;

function promptUtilisateur(affirmations: ReadonlyArray<string>): string {
  return (
    `Vérifie les ${affirmations.length} affirmations suivantes :\n\n` +
    affirmations.map((a, i) => `Affirmation ${i + 1} : « ${a} »`).join("\n")
  );
}

/**
 * Réserve maximale de frais fixes : recherches + jetons. Avec l'outil serveur, chaque tour de
 * la boucle interne RELIT tous les résultats précédents en entrée : pour n recherches
 * successives, l'entrée cumulée vaut au plus R × n(n+1)/2 (borne quadratique, pas linéaire).
 * La sortie est comptée à `max_tokens` pour chacun des n+1 tours.
 */
export function fraisFixesMaxUsd(
  n: number = MAX_RECHERCHES,
  /** Lectures de page (`web_fetch`) : gratuites, mais leur texte compte en entrée. */
  lecturesPages = 0,
  jetonsParLecture = 0,
  /** Plafond de sortie de l'appel : la réservation doit couvrir ce que l'appel peut produire. */
  maxTokens: number = MAX_TOKENS_SORTIE,
): number {
  return (
    n * PRIX_RECHERCHE_USD +
    computeCost(
      MODELES.court,
      JETONS_ENTREE_PAR_RECHERCHE * ((n * (n + 1)) / 2 + n * lecturesPages) +
        lecturesPages * jetonsParLecture * (n + lecturesPages + 1),
      maxTokens * Math.max(1, n + lecturesPages),
      0,
      0,
    )
  );
}

export function urlValide(u: unknown): u is string {
  if (typeof u !== "string") return false;
  try {
    const p = new URL(u);
    return p.protocol === "https:" || p.protocol === "http:";
  } catch {
    return false;
  }
}

/** Sources RÉELLEMENT renvoyées par l'outil (jamais celles que le modèle écrit seul). */
export function sourcesDeLaRecherche(reponse: ReponseMessages): {
  sources: Map<string, string>;
  erreurs: number;
} {
  const sources = new Map<string, string>();
  let erreurs = 0;
  for (const bloc of reponse.content) {
    if (bloc.type === "web_search_tool_result") {
      if (Array.isArray(bloc.content)) {
        for (const r of bloc.content as Array<{ url?: unknown; title?: unknown }>) {
          if (urlValide(r?.url)) sources.set(r.url, typeof r.title === "string" ? r.title : "");
        }
      } else {
        erreurs += 1; // objet `web_search_tool_result_error`
      }
    }
    if (bloc.type === "text" && Array.isArray(bloc.citations)) {
      for (const c of bloc.citations) {
        if (urlValide(c?.url) && !sources.has(c.url)) sources.set(c.url, c.title ?? "");
      }
    }
  }
  return { sources, erreurs };
}

const STATUTS_CONNUS: ReadonlySet<unknown> = new Set(["verifiee", "refutee", "non-verifiee"]);

function analyserVerdicts(
  texte: string,
  affirmations: ReadonlyArray<string>,
  sourcesTrouvees: ReadonlyMap<string, string>,
): { verdicts: ReadonlyArray<VerdictAffirmation>; sansVerdict: number } {
  const debut = texte.indexOf("[");
  const fin = texte.lastIndexOf("]");
  let brut: Array<{ id?: unknown; statut?: unknown; sources?: unknown; note?: unknown }> = [];
  if (debut !== -1 && fin > debut) {
    try {
      const parse: unknown = JSON.parse(texte.slice(debut, fin + 1));
      if (Array.isArray(parse)) brut = parse as typeof brut;
    } catch {
      brut = [];
    }
  }
  let sansVerdict = 0;
  const verdicts = affirmations.map((affirmation, i) => {
    const ligne = brut.find((b) => b?.id === i + 1);
    const statutBrut = ligne?.statut;
    if (!STATUTS_CONNUS.has(statutBrut)) sansVerdict += 1;
    const sources = Array.isArray(ligne?.sources)
      ? (ligne.sources as unknown[]).filter(
          (u): u is string => urlValide(u) && sourcesTrouvees.has(u),
        )
      : [];
    const note = typeof ligne?.note === "string" ? ligne.note.slice(0, 400) : "";
    // « verifiee » exige une source RÉELLEMENT trouvée ; sinon non vérifiée (fail-closed).
    if (statutBrut === "verifiee" && sources.length > 0) {
      return { affirmation, statut: "verifiee" as const, sources, note };
    }
    if (statutBrut === "refutee") {
      return { affirmation, statut: "refutee" as const, sources, note };
    }
    return {
      affirmation,
      statut: "non-verifiee" as const,
      sources,
      note: note || "Aucune source fiable confirmée",
    };
  });
  return { verdicts, sansVerdict };
}

/**
 * Vérifie des affirmations. Lève `FactCheckClaudeError` au moindre problème : l'appelant
 * traite alors l'article comme NON vérifié. Les affirmations au-delà de `MAX_AFFIRMATIONS`
 * restent « non-verifiee » (jamais supposées vraies).
 */
export async function verifierAffirmationsAvecClaude(
  args: {
    readonly jobId: string;
    readonly contentType: string;
    readonly affirmations: ReadonlyArray<string>;
  },
  deps: DependancesFactCheck = {},
): Promise<ResultatFactCheck> {
  const appeler = deps.appeler ?? appelerMessagesApi;
  const reserver = deps.reserver ?? assertPlafondsClaude;
  const solder = deps.solder ?? solderReservation;

  if (args.affirmations.length === 0) {
    return { verdicts: [], sources: [], recherches: 0, coutUsd: 0 };
  }
  const aVerifier = args.affirmations.slice(0, MAX_AFFIRMATIONS);
  const restantes = args.affirmations.slice(MAX_AFFIRMATIONS);
  const model = MODELES.court;
  const userPrompt = promptUtilisateur(aVerifier);

  // Après le délai maximal, rien n'est réservé.
  leverSiExecutionAbandonnee();

  // 1. Réservation AVANT l'appel (plafonds jour/mois, réserve Qualiopi, suspension, type).
  let accord: AccordBlogClaude;
  try {
    accord = await reserver(
      {
        jobId: args.jobId,
        contentType: args.contentType,
        role: "text",
        systemPrompt: SYSTEME,
        userPrompt,
        maxTokens: MAX_TOKENS_SORTIE,
      } as GenerationRequest,
      "court",
      new Date(),
      fraisFixesMaxUsd(),
    );
  } catch (err) {
    throw new FactCheckClaudeError(
      `Réservation de coût refusée : ${err instanceof Error ? err.message : String(err)}`,
      "plafond_ou_config",
    );
  }

  // 2. Appel. Sur erreur, la réservation reste au MAXIMUM (on compte trop, jamais trop peu),
  //    sauf si rien n'a pu être facturé (voir `solderAppelEchoue`).
  let reponse: ReponseMessages;
  try {
    reponse = await appeler({
      model,
      max_tokens: MAX_TOKENS_SORTIE,
      system: SYSTEME,
      messages: [{ role: "user", content: userPrompt }],
      tools: [{ type: "web_search_20250305", name: "web_search", max_uses: MAX_RECHERCHES }],
    });
  } catch (err) {
    throw await solderAppelEchoue(err, accord, solder, { jobId: args.jobId, role: "fact-check" });
  }

  // 3. Solde au coût RÉEL (jetons + recherches). Usage absent = réservation maximale gardée.
  const usage = reponse.usage;
  if (!usage || typeof usage.input_tokens !== "number" || typeof usage.output_tokens !== "number") {
    throw new FactCheckClaudeError(
      "Usage absent de la réponse : coût non établi, réservation maximale conservée",
      "reponse_invalide",
      undefined,
      fraisFixesMaxUsd(),
      "usage_absent",
    );
  }
  const recherches = recherchesFacturees(reponse);
  const lecture = usage.cache_read_input_tokens ?? 0;
  const ecriture = usage.cache_creation_input_tokens ?? 0;
  const coutUsd =
    computeCost(model, usage.input_tokens, usage.output_tokens, lecture, ecriture) +
    recherches * PRIX_RECHERCHE_USD;
  await solder(accord.reservation.id, coutUsd, {
    input: usage.input_tokens + lecture + ecriture,
    output: usage.output_tokens,
  });

  // 4. Lecture fail-closed.
  if (reponse.stop_reason === "pause_turn" || reponse.stop_reason === "max_tokens") {
    throw new FactCheckClaudeError(
      `Réponse incomplète (${reponse.stop_reason}) : article non vérifié`,
      "reponse_invalide",
      undefined,
      coutUsd,
      reponse.stop_reason,
    );
  }
  const { sources, erreurs } = sourcesDeLaRecherche(reponse);
  if (erreurs > 0 && sources.size === 0) {
    throw new FactCheckClaudeError("Recherche web indisponible", "appel");
  }
  const texte = reponse.content
    .filter((b) => b.type === "text" && typeof b.text === "string")
    .map((b) => b.text as string)
    .join("\n");
  const lus = analyserVerdicts(texte, aVerifier, sources);
  const verdicts = [
    ...lus.verdicts,
    ...restantes.map((affirmation): VerdictAffirmation => ({
      affirmation,
      statut: "non-verifiee",
      sources: [],
      note: "Au-delà du nombre d'affirmations vérifiables en un appel",
    })),
  ];
  return {
    verdicts,
    sources: [...sources].map(([url, title]) => ({ url, title })),
    recherches,
    coutUsd,
    ...(lus.sansVerdict > 0 ? { sansVerdict: lus.sansVerdict } : {}),
  };
}
