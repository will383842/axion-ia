#!/usr/bin/env tsx
/**
 * RÉPÉTITION de la chaîne de rédaction du blog (C36) : joue la chaîne éditoriale sur UN titre du
 * plan 2027, HORS PROD, avec la vraie API Anthropic, sans RIEN écrire (ni base, ni Redis, ni
 * publication, ni e-mail). Sert à voir, en un essai, ce que la chaîne fait d'un titre : sortie
 * brute du modèle, erreurs de schéma, refus, coût et durée PAR RÔLE.
 *
 * ── Lancer ────────────────────────────────────────────────────────────────────────────────────
 *   pnpm content:repetition -- --titre <id ou texte du plan> [options]
 *
 *   --titre <id|texte>   un sujet du plan (id « E01 », « C035 »… ou morceau de la question) ;
 *                        sans lui : le premier titre de la liste prioritaire 2027
 *   --tous-les-roles     si un rôle échoue, le rapport le note et le rôle SUIVANT reçoit une
 *                        entrée d'exemple valide (fixtures) : un seul essai montre TOUS les défauts
 *   --plafond <usd>      plafond de coût EN MÉMOIRE (défaut 3) ; atteint : arrêt propre, rapport partiel
 *   --sortie <fichier>   rapport JSON (nom commençant par « repetition- », fichier inexistant ;
 *                        défaut : repetition-<date>-<heure>.json, aussi écrit sur stdout)
 *   --sans-reseau        n'envoie aucune requête HEAD pour tester les liens (réponse simulée)
 *   --simuler            faux modèle (réponses d'exemple) : ZÉRO appel payant, sert aux tests
 *
 * ── Coût ──────────────────────────────────────────────────────────────────────────────────────
 *   Environ 0,3 à 1 $ par titre (Opus 5.5 + Sonnet 5.5, recherches web comprises). Le plafond
 *   (--plafond, 3 $ par défaut, comme la production) ARRÊTE la chaîne : le pire cas de chaque appel
 *   est réservé avant l'envoi, et gardé si l'appel échoue (« coût non établi, compté au maximum »).
 *   Mais un seul appel peut dépasser le plafond : le pire cas ne compte pas les jetons des résultats
 *   web_search (même limite qu'en production). --simuler ne coûte rien.
 *   Les plafonds de production s'appliquent aussi (3 $ par contenu, plafonds par rôle) : un
 *   --plafond au-dessus de 3 ne sert donc à rien.
 *
 * ── Ce que le script N'ÉCRIT PAS ──────────────────────────────────────────────────────────────
 *   Rien en base, rien dans Redis, aucune file, aucune publication : tous les ports d'écriture de la
 *   chaîne sont en mémoire. Seul fichier écrit : le rapport JSON. La porte qualité n'est PAS jouée
 *   (son graphe d'import ouvre Prisma) : elle est remplacée par une porte « neutre » dite telle dans
 *   le rapport (`porte.jouee: false`).
 *
 * ── Garde-fous au démarrage ───────────────────────────────────────────────────────────────────
 *   Refus de démarrer si DATABASE_URL ou REDIS_URL sont absentes ou ne pointent pas vers
 *   `stub.invalid` (jamais contre la prod), et si ANTHROPIC_API_KEY manque hors --simuler.
 *   Exemple : DATABASE_URL=postgresql://stub:stub@stub.invalid:5432/stub \
 *             REDIS_URL=redis://stub.invalid:6379 ANTHROPIC_API_KEY=… pnpm content:repetition
 *   La clé n'est lue que dans ANTHROPIC_API_KEY et n'apparaît jamais dans le rapport.
 *
 * ── Ordre de la chaîne en --tous-les-roles ────────────────────────────────────────────────────
 *   L'orchestrateur s'arrête au premier échec ; ce mode enchaîne donc les rôles directement, dans
 *   le MÊME ordre que `lancerContenu` : R2 stratège (brief) → R3 collecteur (faits) → R4 rédacteur
 *   (article) → R5 expert (critique) → R6 vérificateur (faits) → R7 éditeur (forme) → porte.
 *   Une seule passe : aucune réécriture ciblée n'est jouée, les corrections demandées sont notées.
 *
 * Aucun import qui ouvre Prisma ou Redis (vérifié par `__tests__/repetition-chaine.spec.ts`).
 */

import { existsSync, writeFileSync } from "node:fs";
import { basename, isAbsolute, relative, resolve } from "node:path";

import { PLAN_COMPLET } from "@/server/content-gen/plan-365/plan-complet";
import type { SujetPlan365 } from "@/server/content-gen/plan-365/types";
import { guideConvictionActif } from "@/server/content-gen/brand/guide-conviction";
import {
  lancerContenu,
  type Besoin,
  type BriefPret,
  type ContenuARelire,
  type EvenementJournal,
  type IssueContenu,
  type LigneRefusChaine,
  type PortsChaine,
  type RepriseApresEcriture,
} from "@/server/content-gen/chaine/orchestrateur";
import { CRITERES_BLOQUANTS, type CodeRefus } from "@/server/content-gen/chaine/codes-refus";
import type {
  EntreePorte,
  ResultatAppelPorte,
  SortiePorte,
} from "@/server/content-gen/chaine/contrat-porte";
import { testerLienExterne } from "@/server/content-gen/chaine/branchement/tester-lien-externe";
import {
  CompteurCout,
  MODELES_ROLES,
  PlafondAtteintError,
  estimerCoutMax,
  hrefInterdit,
  type AppelModele,
  type ReponseModele,
  type RequeteModele,
  type RoleChaine,
  type SourceLue,
} from "@/server/content-gen/chaine/roles/commun";
import {
  collecterFaits,
  type FaitSource,
} from "@/server/content-gen/chaine/roles/collecteur-faits";
import { editerForme } from "@/server/content-gen/chaine/roles/editeur-forme";
import { critiquerArticle } from "@/server/content-gen/chaine/roles/expert-critique";
import { redigerArticle, type ArticleRedige } from "@/server/content-gen/chaine/roles/redacteur";
import { GABARITS, type Gabarit } from "@/server/content-gen/chaine/roles/structure-hn";
import {
  PREFIXE_REFERENCE_PLAN365,
  strategeBrief,
  type ContextePlan365,
} from "@/server/content-gen/chaine/roles/strateg-brief";
import {
  verifierFaits,
  type ResultatLien,
} from "@/server/content-gen/chaine/roles/verificateur-faits";

import {
  REPONSE_EXPERT_SIMULEE,
  REPONSE_VERIFICATEUR_SIMULEE,
  articleExemple,
  briefExemple,
  faitsExemple,
  pagesConcurrentesExemple,
  reponseArticleSimulee,
  reponseCollecteurSimulee,
  reponseStrategSimulee,
  sourcesOfficiellesExemple,
  type TitreRepetition,
} from "./repetition-chaine.fixtures";

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────────────────────────────────────────

export interface OptionsRepetition {
  readonly titre?: string;
  readonly tousLesRoles: boolean;
  readonly plafondUsd: number;
  readonly sortie?: string;
  readonly sansReseau: boolean;
  readonly simuler: boolean;
}

/** Réponse brute d'un appel au modèle, avec ce que le port `AppelModele` ne transporte pas. */
export interface ReponseBrute extends ReponseModele {
  readonly stopReason: string | null;
}

export type AppelBrut = (
  requete: RequeteModele & { readonly role: RoleChaine; readonly modele: string },
) => Promise<ReponseBrute>;

export interface DepsRepetition {
  readonly env?: Readonly<Record<string, string | undefined>>;
  readonly maintenant?: () => Date;
  /** Remplace l'appel au modèle (tests : faux modèle qui échoue). Défaut : API réelle, ou faux avec --simuler. */
  readonly appelBase?: AppelBrut;
  readonly testerLien?: (url: string) => Promise<ResultatLien>;
  readonly ecrireFichier?: (chemin: string, contenu: string) => void;
}

export interface AppelRapport {
  readonly entree_resumee: string;
  readonly sortie_brute: string;
  readonly cout_usd: number;
  readonly duree_ms: number;
  readonly stop_reason: string | null;
  readonly erreur?: string;
}

export interface RapportRole {
  readonly role: RoleChaine | "porte";
  readonly modele: string;
  readonly joue: boolean;
  readonly statut: "ok" | "echec" | "non_joue";
  readonly entree_resumee: string;
  /** Ce rôle a reçu l'entrée d'exemple parce que le rôle précédent avait échoué (--tous-les-roles). */
  readonly entree_exemple_utilisee: boolean;
  readonly appels: ReadonlyArray<AppelRapport>;
  /** Dernière sortie brute du modèle pour ce rôle. */
  readonly sortie_brute: string;
  readonly erreurs_schema: ReadonlyArray<string>;
  readonly refus: ReadonlyArray<{ readonly code: string; readonly raison: string }>;
  readonly erreurs: ReadonlyArray<string>;
  readonly notes: ReadonlyArray<string>;
  readonly cout_usd: number;
  readonly duree_ms: number;
  readonly stop_reason: string | null;
  /** stop_reason max_tokens ou pause_turn : la sortie du modèle est incomplète. */
  readonly sortie_tronquee: boolean;
}

export interface RapportRepetition {
  readonly version: 1;
  readonly date: string;
  readonly mode: "normal" | "tous-les-roles";
  readonly simule: boolean;
  readonly titre: { readonly id: string; readonly question: string; readonly motCle: string };
  readonly roles: ReadonlyArray<RapportRole>;
  readonly porte: { readonly jouee: false; readonly note: string };
  readonly total: {
    readonly cout_usd: number;
    readonly duree_ms: number;
    readonly appels: number;
    readonly plafond_usd: number;
    readonly plafond_atteint: boolean;
  };
  readonly issue: Record<string, unknown>;
  readonly journal: ReadonlyArray<string>;
}

/** Levée AVANT tout fetch : aucune requête partie, la réservation du plafond est rendue. */
export class CleManquanteError extends Error {
  constructor() {
    super("ANTHROPIC_API_KEY manquante");
    this.name = "CleManquanteError";
  }
}

const masquer = (m: string): string => {
  let sortie = m.replace(/sk-ant-[A-Za-z0-9_-]+/g, "[clé masquée]");
  const cle = process.env.ANTHROPIC_API_KEY;
  if (cle !== undefined && cle.length >= 8) sortie = sortie.split(cle).join("[clé masquée]");
  return sortie;
};

export class RefusDemarrage extends Error {
  constructor(readonly raisons: ReadonlyArray<string>) {
    super(`Démarrage refusé : ${raisons.join(" ; ")}`);
    this.name = "RefusDemarrage";
  }
}

export const PLAFOND_DEFAUT_USD = 3;
export const ORDRE_ROLES: ReadonlyArray<RoleChaine> = [
  "strateg",
  "collecteur",
  "redacteur",
  "expert",
  "verificateur",
  "editeur",
];
const URL_SITE = "https://axion-ia.com";

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Arguments et garde-fous
// ─────────────────────────────────────────────────────────────────────────────────────────────

export function lireArguments(argv: ReadonlyArray<string>): OptionsRepetition {
  let titre: string | undefined;
  let sortie: string | undefined;
  let plafondUsd = PLAFOND_DEFAUT_USD;
  let tousLesRoles = false;
  let sansReseau = false;
  let simuler = false;
  const valeur = (i: number, nom: string): string => {
    const v = argv[i + 1];
    if (v === undefined || v.startsWith("--"))
      throw new RefusDemarrage([`${nom} attend une valeur`]);
    return v;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (a === "--") continue;
    if (a === "--titre") titre = valeur(i++, a);
    else if (a === "--sortie") {
      sortie = valeur(i++, a);
      if (!/^repetition-[\w.-]+\.json$/.test(basename(sortie)))
        throw new RefusDemarrage([
          "--sortie : le nom du fichier doit être de la forme « repetition-<nom>.json »",
        ]);
      const rel = relative(process.cwd(), resolve(sortie));
      if (rel.startsWith("..") || isAbsolute(rel))
        throw new RefusDemarrage(["--sortie : le fichier doit rester dans le dossier courant"]);
      if (existsSync(sortie))
        throw new RefusDemarrage([`--sortie : « ${sortie} » existe déjà (aucun écrasement)`]);
    } else if (a === "--plafond") {
      const n = Number(valeur(i++, a));
      if (!Number.isFinite(n) || n <= 0)
        throw new RefusDemarrage(["--plafond attend un nombre > 0"]);
      plafondUsd = n;
    } else if (a === "--tous-les-roles") tousLesRoles = true;
    else if (a === "--sans-reseau") sansReseau = true;
    else if (a === "--simuler") simuler = true;
    else throw new RefusDemarrage([`option inconnue : ${a}`]);
  }
  return {
    ...(titre !== undefined ? { titre } : {}),
    tousLesRoles,
    plafondUsd,
    ...(sortie !== undefined ? { sortie } : {}),
    sansReseau,
    simuler,
  };
}

const pointeVersStub = (url: string | undefined): boolean => {
  if (url === undefined || url.trim() === "") return false;
  try {
    const h = new URL(url).hostname;
    return h === "stub.invalid" || h.endsWith(".stub.invalid");
  } catch {
    return false;
  }
};

/** Raisons de refuser de démarrer (liste vide = on peut y aller). */
export function verifierEnvironnement(
  env: Readonly<Record<string, string | undefined>>,
  options: Pick<OptionsRepetition, "simuler">,
): string[] {
  const raisons: string[] = [];
  if (!pointeVersStub(env["DATABASE_URL"])) {
    raisons.push("DATABASE_URL absente ou ne pointe pas vers stub.invalid (jamais contre la prod)");
  }
  if (!pointeVersStub(env["REDIS_URL"])) {
    raisons.push("REDIS_URL absente ou ne pointe pas vers stub.invalid (jamais contre la prod)");
  }
  if (!options.simuler && (env["ANTHROPIC_API_KEY"] ?? "").trim() === "") {
    raisons.push("ANTHROPIC_API_KEY manquante (hors --simuler)");
  }
  return raisons;
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Titre du plan et besoin
// ─────────────────────────────────────────────────────────────────────────────────────────────

const normaliser = (s: string) =>
  s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();

export function trouverSujet(
  critere: string | undefined,
  plan: ReadonlyArray<SujetPlan365> = PLAN_COMPLET,
): SujetPlan365 {
  if (critere === undefined || critere.trim() === "") {
    const premier = plan[0];
    if (!premier) throw new RefusDemarrage(["le plan est vide"]);
    return premier;
  }
  const c = critere.trim();
  const parId = plan.find((s) => s.id.toLowerCase() === c.toLowerCase());
  if (parId) return parId;
  const n = normaliser(c);
  const exact = plan.find((s) => normaliser(s.question) === n);
  if (exact) return exact;
  const partiels = plan.filter((s) => normaliser(s.question).includes(n));
  if (partiels.length === 1) return partiels[0]!;
  if (partiels.length > 1) {
    throw new RefusDemarrage([
      `« ${c} » correspond à ${partiels.length} titres, précisez l'id (ex. ${partiels
        .slice(0, 3)
        .map((s) => s.id)
        .join(", ")})`,
    ]);
  }
  throw new RefusDemarrage([`aucun titre du plan ne correspond à « ${c} »`]);
}

// Copie VOLONTAIRE, sans base, de `sujetPlan365Sensible` / `besoinDepuisSujetPlan365` (adaptateurs.ts) :
// ce module-là importe le plan 365, dont le graphe ouvre Prisma. Un test compare les deux (Prisma mocké).
// Écarts assumés : pas de `tacheSujet` ni de `situations` (catalogue de réalisations).
const MOTIFS_SENSIBLES =
  /(?<![\p{L}\d])(ai act|rgpd|cnil|cse|anssi|opco|cpf|loi|décrets?|règlement|réglementa\p{L}*|légifrance|code du travail|subventions?|aides? (?:publiques?|financières?|de l'état)|conformité|juridiques?|obligations?|sanctions?)(?![\p{L}\d])/iu;

export function sujetSensible(sujet: SujetPlan365): boolean {
  if (sujet.titreDate) return true;
  const texte = [
    sujet.question,
    sujet.motCle,
    sujet.angle ?? "",
    ...(sujet.sourcesOfficielles ?? []),
  ].join(" \n ");
  return MOTIFS_SENSIBLES.test(texte);
}

function liensInternes(sujet: SujetPlan365): string[] {
  const sortie: string[] = [];
  for (const brut of sujet.liensInternes ?? []) {
    const chemin = brut.trim();
    if (!chemin.startsWith("/") || chemin.startsWith("//")) continue;
    const lien = /^\/fr(\/|$)/.test(chemin) ? chemin : `/fr${chemin}`;
    if (hrefInterdit(lien) || sortie.includes(lien)) continue;
    sortie.push(lien);
  }
  return sortie;
}

export function besoinRepetition(sujet: SujetPlan365, contenuId: string): Besoin {
  const contextePlan: ContextePlan365 = {
    angle: sujet.angle?.trim() ? sujet.angle.trim() : null,
    longueurCible: typeof sujet.longueurCible === "number" ? sujet.longueurCible : null,
    liensInternes: liensInternes(sujet),
    sourcesOfficielles: [...(sujet.sourcesOfficielles ?? [])],
    ...((GABARITS as ReadonlyArray<string>).includes(sujet.modele)
      ? { gabaritImpose: sujet.modele as Gabarit }
      : {}),
    ...(sujet.motCle?.trim() ? { motCle: sujet.motCle.trim() } : {}),
    ...(sujet.metaTitre?.trim() ? { metaTitreImpose: sujet.metaTitre.trim() } : {}),
  };
  return {
    contenuId,
    strateg: {
      besoin: {
        question: sujet.question,
        origine: "plan-editorial",
        reference: `${PREFIXE_REFERENCE_PLAN365}${sujet.id}`,
      },
      noteTerrain: null,
      questionsConnues: [],
      donneePropreDisponible: false,
      contextePlan,
    },
    sujetSensible: sujetSensible(sujet),
    ...(sujet.secteurSlug ? { secteurSlug: sujet.secteurSlug } : {}),
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Appel au modèle : vrai (API Messages), faux (--simuler), enregistreur avec plafond en mémoire
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Tarifs $ / million de jetons (entrée, sortie) : COPIE de `roles/commun.ts` (non exportée) ; un test
 * vérifie qu'elle donne les mêmes montants que `estimerCoutMax`. Recherche web : 0,01 $ pièce.
 */
export const TARIFS_USD_PAR_MILLION: Readonly<Record<string, { entree: number; sortie: number }>> =
  {
    "claude-opus-5-5": { entree: 4, sortie: 20 },
    "claude-sonnet-5-5": { entree: 2, sortie: 10 },
  };
const PRIX_RECHERCHE_USD = 0.01;
const JETONS_PAR_LECTURE = 8000;
const OUTIL_RECHERCHE = "web_search_20260318";
const OUTIL_LECTURE = "web_fetch_20260318";

interface BlocReponse {
  readonly type: string;
  readonly text?: unknown;
  readonly name?: unknown;
  readonly content?: unknown;
  readonly citations?: ReadonlyArray<{ url?: unknown; title?: unknown }>;
}
interface ReponseMessages {
  readonly content: ReadonlyArray<BlocReponse>;
  readonly stop_reason?: string | null;
  readonly usage?: {
    readonly input_tokens?: number;
    readonly output_tokens?: number;
    readonly cache_read_input_tokens?: number;
    readonly cache_creation_input_tokens?: number;
    readonly server_tool_use?: { readonly web_search_requests?: number };
  };
}

const urlOk = (u: unknown): u is string => typeof u === "string" && /^https?:\/\//i.test(u);

/** Pages lues par `web_fetch` (texte), puis résultats de recherche : mêmes règles que la production. */
export function sourcesDeLaReponse(reponse: ReponseMessages): SourceLue[] {
  const parUrl = new Map<string, SourceLue>();
  for (const b of reponse.content) {
    if (b.type === "web_search_tool_result" && Array.isArray(b.content)) {
      for (const r of b.content as Array<{ url?: unknown; title?: unknown }>) {
        if (urlOk(r?.url))
          parUrl.set(r.url, { url: r.url, titre: typeof r.title === "string" ? r.title : "" });
      }
    }
    if (b.type === "text" && Array.isArray(b.citations)) {
      for (const c of b.citations) {
        if (urlOk(c?.url) && !parUrl.has(c.url)) {
          parUrl.set(c.url, { url: c.url, titre: typeof c.title === "string" ? c.title : "" });
        }
      }
    }
  }
  for (const b of reponse.content) {
    if (b.type !== "web_fetch_tool_result") continue;
    const c = b.content as
      | {
          type?: unknown;
          url?: unknown;
          content?: { title?: unknown; source?: { data?: unknown } };
        }
      | undefined;
    if (!c || c.type !== "web_fetch_result" || !urlOk(c.url)) continue;
    const data = c.content?.source?.data;
    const titre =
      typeof c.content?.title === "string" ? c.content.title : (parUrl.get(c.url)?.titre ?? "");
    parUrl.set(c.url, { url: c.url, titre, texte: typeof data === "string" ? data : "" });
  }
  return [...parUrl.values()];
}

function outilsDe(requete: RequeteModele): Array<Record<string, unknown>> {
  const outils: Array<Record<string, unknown>> = [];
  if (requete.outils?.includes("web_search") === true) {
    outils.push({
      type: OUTIL_RECHERCHE,
      name: "web_search",
      max_uses: Math.max(1, requete.maxRecherches ?? 1),
    });
  }
  if (requete.outils?.includes("web_fetch") === true) {
    outils.push({
      type: OUTIL_LECTURE,
      name: "web_fetch",
      max_uses: Math.max(1, requete.maxLectures ?? 1),
      max_content_tokens: JETONS_PAR_LECTURE,
    });
  }
  return outils;
}

/**
 * Vraie API Messages, même requête que la production (`appel-modele-io.ts`) mais SANS réservation de
 * coût en base (importer ce module ouvrirait Prisma/Redis) : le plafond est tenu en mémoire par
 * `creerEnregistreur`. Clé lue dans ANTHROPIC_API_KEY, jamais écrite nulle part.
 */
export function creerAppelReel(
  env: Readonly<Record<string, string | undefined>>,
  fetchImpl: typeof fetch = fetch,
): AppelBrut {
  return async (requete) => {
    const cle = (env["ANTHROPIC_API_KEY"] ?? "").trim();
    if (cle === "") throw new CleManquanteError();
    const outils = outilsDe(requete);
    const rep = await fetchImpl("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": cle,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: requete.modele,
        max_tokens: requete.maxTokens,
        output_config: { effort: "low" },
        system: requete.system,
        messages: [{ role: "user", content: requete.user }],
        ...(outils.length > 0 ? { tools: outils } : {}),
      }),
      signal: AbortSignal.timeout(300_000),
    });
    if (!rep.ok) {
      let detail = "";
      try {
        const corps = (await rep.json()) as { error?: { message?: unknown } };
        if (typeof corps?.error?.message === "string") detail = corps.error.message;
      } catch {
        // corps illisible : le statut suffit
      }
      throw new Error(
        `API Anthropic : HTTP ${rep.status}${detail ? ` : ${masquer(detail).slice(0, 300)}` : ""}`,
      );
    }
    const reponse = (await rep.json()) as ReponseMessages;
    const usage = reponse.usage;
    if (
      !usage ||
      typeof usage.input_tokens !== "number" ||
      typeof usage.output_tokens !== "number"
    ) {
      throw new Error("Usage absent de la réponse : coût non établi");
    }
    const t = TARIFS_USD_PAR_MILLION[requete.modele] ?? { entree: 15, sortie: 75 };
    const lecture = usage.cache_read_input_tokens ?? 0;
    const ecriture = usage.cache_creation_input_tokens ?? 0;
    const recherches =
      usage.server_tool_use?.web_search_requests ??
      reponse.content.filter((b) => b.type === "server_tool_use" && b.name === "web_search").length;
    // Lecture de cache à 5 % de l'entrée, écriture à 125 % : ordre de grandeur, le plafond a de la marge.
    const coutUsd =
      (usage.input_tokens * t.entree +
        lecture * t.entree * 0.05 +
        ecriture * t.entree * 1.25 +
        usage.output_tokens * t.sortie) /
        1_000_000 +
      recherches * PRIX_RECHERCHE_USD;
    const texte = reponse.content
      .filter((b) => b.type === "text" && typeof b.text === "string")
      .map((b) => b.text as string)
      .join("\n");
    return {
      texte,
      coutUsd,
      sources: sourcesDeLaReponse(reponse),
      stopReason: reponse.stop_reason ?? null,
    };
  };
}

/** Coûts fictifs par rôle du faux modèle : même ordre de grandeur qu'un vrai passage (~0,8 $ en tout). */
const COUT_SIMULE_USD: Readonly<Record<RoleChaine, number>> = {
  chercheur: 0.02,
  strateg: 0.15,
  collecteur: 0.12,
  redacteur: 0.3,
  expert: 0.08,
  verificateur: 0.07,
  editeur: 0.1,
  alt: 0.01,
};

/**
 * Faux modèle (--simuler) : rend, selon le rôle, une réponse d'exemple qui passe les schémas et les
 * contrôles des vrais rôles. Zéro réseau, zéro coût réel. L'éditeur rend l'article du rédacteur tel quel.
 */
export function creerFauxModele(titre: TitreRepetition, maintenant: () => Date): AppelBrut {
  const article = articleExemple(titre);
  let dernierArticle = article;
  return async (requete) => {
    const cout = COUT_SIMULE_USD[requete.role];
    const base = { coutUsd: cout, stopReason: "end_turn" as string | null };
    switch (requete.role) {
      case "strateg":
        return {
          ...base,
          texte: reponseStrategSimulee(titre),
          sources: pagesConcurrentesExemple(),
        };
      case "collecteur":
        return {
          ...base,
          texte: reponseCollecteurSimulee(maintenant()),
          sources: sourcesOfficiellesExemple(maintenant()),
        };
      case "redacteur":
        dernierArticle = article;
        return { ...base, texte: reponseArticleSimulee(article), sources: [] };
      case "expert":
        return { ...base, texte: REPONSE_EXPERT_SIMULEE, sources: [] };
      case "verificateur":
        return { ...base, texte: REPONSE_VERIFICATEUR_SIMULEE, sources: [] };
      case "editeur":
        return { ...base, texte: reponseArticleSimulee(dernierArticle), sources: [] };
      default:
        return { ...base, texte: "{}", sources: [] };
    }
  };
}

const unePhrase = (s: string, max = 300) => s.replace(/\s+/g, " ").trim().slice(0, max);

interface Enregistreur {
  readonly appel: AppelModele;
  readonly appels: Array<{ readonly role: RoleChaine } & AppelRapport>;
  readonly cumulUsd: () => number;
  readonly plafondAtteint: () => boolean;
}

/**
 * Enveloppe l'appel : modèle imposé par le rôle (comme la production), plafond de coût EN MÉMOIRE
 * (refus AVANT l'appel si le pire cas dépasse ce qui reste, et après tout dépassement constaté), et
 * enregistrement de chaque appel pour le rapport.
 */
export function creerEnregistreur(base: AppelBrut, plafondUsd: number): Enregistreur {
  const appels: Array<{ readonly role: RoleChaine } & AppelRapport> = [];
  let cumul = 0;
  let atteint = false;
  const appel: AppelModele = async (requete) => {
    const attendu = MODELES_ROLES[requete.role];
    if (attendu === undefined || requete.modele !== attendu) {
      throw new Error(`Modèle « ${requete.modele} » refusé pour le rôle « ${requete.role} »`);
    }
    const pireCas = estimerCoutMax(requete.modele, requete);
    if (atteint || cumul + pireCas > plafondUsd) {
      atteint = true;
      throw new PlafondAtteintError(
        `Plafond de répétition de ${plafondUsd} $ atteint ou dépassable (déjà ${cumul.toFixed(4)} $) : aucun appel`,
        requete.role,
      );
    }
    // Réservation du pire cas AVANT l'appel (comme la production) : un appel qui échoue après
    // l'envoi a pu être facturé, il reste compté au maximum.
    const atteintAvant = atteint; // état avant la réservation de cet appel
    cumul += pireCas;
    if (cumul >= plafondUsd) atteint = true;
    const debut = Date.now();
    try {
      const r = await base(requete);
      cumul += r.coutUsd - pireCas;
      if (cumul >= plafondUsd) atteint = true;
      appels.push({
        role: requete.role,
        entree_resumee: unePhrase(requete.user),
        sortie_brute: r.texte,
        cout_usd: r.coutUsd,
        duree_ms: Date.now() - debut,
        stop_reason: r.stopReason,
      });
      return r;
    } catch (e) {
      const sansRequete = e instanceof CleManquanteError;
      if (sansRequete) {
        cumul -= pireCas; // rien n'est parti : réservation rendue
        atteint = atteintAvant || cumul >= plafondUsd;
      }
      appels.push({
        role: requete.role,
        entree_resumee: unePhrase(requete.user),
        sortie_brute: "",
        cout_usd: sansRequete ? 0 : pireCas,
        duree_ms: Date.now() - debut,
        stop_reason: null,
        erreur:
          (e instanceof Error ? masquer(e.message) : "erreur") +
          (sansRequete ? "" : " [coût non établi, compté au maximum]"),
      });
      throw e;
    }
  };
  return { appel, appels, cumulUsd: () => cumul, plafondAtteint: () => atteint };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Ports en mémoire
// ─────────────────────────────────────────────────────────────────────────────────────────────

/**
 * Porte « neutre » : la vraie porte qualité n'est pas jouée ici (son graphe d'import ouvre Prisma),
 * donc AUCUN critère n'est évalué. Tous les bloquants sont posés « ok » pour que la chaîne aille à
 * son terme ; le rapport dit `porte.jouee: false`. Ne jamais lire ce « ok » comme un verdict.
 */
export function porteNeutre(): ResultatAppelPorte {
  const sortie: SortiePorte = {
    versionPorte: "repetition-porte-neutre",
    verdict: "publiable",
    note: 90,
    criteres: CRITERES_BLOQUANTS.map((id) => ({
      id,
      etat: "ok" as const,
      preuve: "non évalué (répétition hors prod)",
      raison: "",
    })),
  };
  return { etat: "ok", sortie, coutUsd: 0 };
}

export interface Memoire {
  readonly refus: LigneRefusChaine[];
  readonly journal: EvenementJournal[];
  readonly deposes: ContenuARelire[];
}

export function creerPortsMemoire(
  appel: AppelModele,
  memoire: Memoire,
  opts: {
    readonly maintenant: () => Date;
    readonly sansReseau: boolean;
    readonly testerLien?: (url: string) => Promise<ResultatLien>;
    readonly env: Readonly<Record<string, string | undefined>>;
  },
): PortsChaine {
  const briefs = new Map<string, BriefPret>();
  const faits = new Map<string, ReadonlyArray<FaitSource>>();
  const reprises = new Map<string, RepriseApresEcriture>();
  const testerLien =
    opts.testerLien ??
    (opts.sansReseau
      ? async (url: string): Promise<ResultatLien> => ({ statut: 200, urlFinale: url })
      : (url: string) => testerLienExterne(url));
  return {
    appel,
    consignes: { conviction: guideConvictionActif(opts.env), registre: "direct" },
    maintenant: opts.maintenant,
    urlSite: URL_SITE,
    urlCouvrante: () => null,
    pageProprietaire: () => null,
    pagesReelles: () => [],
    testerLien,
    appelerPorte: async (_entree: EntreePorte) => porteNeutre(),
    enregistrerRefus: async (l) => void memoire.refus.push(l),
    journaliser: async (e) => void memoire.journal.push(e),
    deposerEnRelecture: async (c) => void memoire.deposes.push(c),
    relireBrief: async (id) => briefs.get(id) ?? null,
    relireFaits: async (id) => faits.get(id) ?? null,
    memoriserBrief: async (id, b) => void briefs.set(id, b),
    memoriserFaits: async (id, f) => void faits.set(id, f),
    memoriserArticle: async (id, article, reecritures) =>
      void reprises.set(id, { article, reecritures }),
    memoriserVerdict: async (id, sortie) => {
      const r = reprises.get(id);
      if (r) reprises.set(id, { ...r, verdict: sortie });
    },
    relireReprise: async (id) => reprises.get(id) ?? null,
    verifierAvantEcriture: async () => null,
  };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Rapport
// ─────────────────────────────────────────────────────────────────────────────────────────────

const somme = (xs: ReadonlyArray<number>) => xs.reduce((a, b) => a + b, 0);
const arrondi = (n: number) => Math.round(n * 1e6) / 1e6;

interface Constat {
  readonly refus: Array<{ code: string; raison: string }>;
  readonly erreursSchema: string[];
  readonly erreurs: string[];
  readonly notes: string[];
  readonly echec: boolean;
  readonly entreeExemple: boolean;
}
const constatVide = (): Constat => ({
  refus: [],
  erreursSchema: [],
  erreurs: [],
  notes: [],
  echec: false,
  entreeExemple: false,
});

const TRONQUES = new Set(["max_tokens", "pause_turn"]);

function rapportDuRole(
  role: RoleChaine,
  appels: ReadonlyArray<{ readonly role: RoleChaine } & AppelRapport>,
  constat: Constat | undefined,
): RapportRole {
  const siens = appels.filter((a) => a.role === role).map(({ role: _r, ...a }) => a);
  const c = constat ?? constatVide();
  const joue = siens.length > 0 || constat !== undefined;
  const dernier = siens[siens.length - 1];
  const erreursAppel = siens.flatMap((a) => (a.erreur ? [a.erreur] : []));
  return {
    role,
    modele: MODELES_ROLES[role],
    joue,
    statut: !joue ? "non_joue" : c.echec || erreursAppel.length > 0 ? "echec" : "ok",
    entree_resumee: siens[0]?.entree_resumee ?? "",
    entree_exemple_utilisee: c.entreeExemple,
    appels: siens,
    sortie_brute: dernier?.sortie_brute ?? "",
    erreurs_schema: c.erreursSchema,
    refus: c.refus.map((r) => ({ code: r.code, raison: masquer(r.raison) })),
    erreurs: [...c.erreurs, ...erreursAppel.filter((e) => !c.erreurs.includes(e))].map(masquer),
    notes: [
      ...c.notes,
      ...(siens.some((a) => TRONQUES.has(a.stop_reason ?? ""))
        ? [
            `SORTIE TRONQUÉE (stop_reason ${siens
              .map((a) => a.stop_reason)
              .filter((x) => TRONQUES.has(x ?? ""))
              .join(", ")}) : la réponse du modèle est incomplète`,
          ]
        : []),
    ],
    sortie_tronquee: siens.some((a) => TRONQUES.has(a.stop_reason ?? "")),
    cout_usd: arrondi(somme(siens.map((a) => a.cout_usd))),
    duree_ms: somme(siens.map((a) => a.duree_ms)),
    stop_reason: dernier?.stop_reason ?? null,
  };
}

function resumeIssue(issue: IssueContenu): Record<string, unknown> {
  if (issue.issue === "a_relire") {
    const c = issue.contenu;
    return {
      issue: "a_relire",
      titre: c.titre,
      metaTitre: c.metaTitre ?? null,
      metaDescription: c.metaDescription,
      note_porte_neutre: c.note,
      reecritures: c.reecrituresFaites,
      cout_usd: arrondi(c.coutUsd),
      article: c.article,
    };
  }
  return { ...issue };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Chaîne directe (--tous-les-roles) : même ordre que `lancerContenu`, sans arrêt au premier échec
// ─────────────────────────────────────────────────────────────────────────────────────────────

async function chaineDirecte(args: {
  readonly besoin: Besoin;
  readonly ports: PortsChaine;
  readonly titre: TitreRepetition;
}): Promise<{ constats: Map<RoleChaine, Constat>; issue: Record<string, unknown> }> {
  const { besoin, ports, titre } = args;
  const compteur = new CompteurCout();
  const constats = new Map<RoleChaine, Constat>();
  const de = (r: RoleChaine): Constat => constats.get(r) ?? constatVide();
  const noter = (r: RoleChaine, f: (c: Constat) => Partial<Constat>) =>
    constats.set(r, { ...de(r), ...f(de(r)) });
  const maintenant = ports.maintenant();
  let arret: string | null = null;

  /** Joue un rôle ; une exception est notée, jamais propagée (sauf plafond : arrêt propre). */
  async function jouer<T>(r: RoleChaine, f: () => Promise<T>): Promise<T | null> {
    constats.set(r, de(r));
    try {
      return await f();
    } catch (e) {
      if (e instanceof PlafondAtteintError) {
        arret = e.message;
        noter(r, (c) => ({ echec: true, erreurs: [...c.erreurs, e.message] }));
        return null;
      }
      const m = e instanceof Error ? e.message : String(e);
      noter(r, (c) => ({ echec: true, erreurs: [...c.erreurs, `exception : ${m}`] }));
      return null;
    }
  }

  // R2 — stratège
  let brief: BriefPret | null = null;
  const rs = await jouer("strateg", () =>
    strategeBrief(
      {
        ...besoin.strateg,
        urlSite: besoin.strateg.urlSite ?? ports.urlSite,
        urlCouvrante: ports.urlCouvrante,
        pageProprietaire: ports.pageProprietaire,
        ...(ports.consignes ? { consignes: ports.consignes } : {}),
      },
      ports.appel,
      compteur,
    ),
  );
  if (rs?.verdict === "brief_pret") brief = rs;
  else if (rs) {
    const code: CodeRefus | undefined = "codeRefus" in rs ? rs.codeRefus : undefined;
    noter("strateg", (c) => ({
      echec: true,
      refus: code ? [...c.refus, { code, raison: rs.raison }] : c.refus,
      erreursSchema:
        "diagnostic" in rs && rs.diagnostic ? [...c.erreursSchema, rs.diagnostic] : c.erreursSchema,
      erreurs: code ? c.erreurs : [...c.erreurs, `${rs.verdict} : ${rs.raison}`],
    }));
  }
  if (arret === null && brief === null) {
    brief = briefExemple(titre, ports.urlSite);
    noter("collecteur", () => ({ entreeExemple: true, notes: ["brief d'exemple (R2 en échec)"] }));
  }

  // R3 — collecteur
  let faits: ReadonlyArray<FaitSource> | null = null;
  if (arret === null && brief) {
    const r3 = await jouer("collecteur", () =>
      collecterFaits(
        {
          sujet: brief!.structure.h1,
          questionsFactuelles: brief!.structure.faitsACollecter,
          sujetSensible: besoin.sujetSensible,
          maintenant,
        },
        ports.appel,
        compteur,
      ),
    );
    if (r3?.verdict === "dossier_complet") faits = r3.faits;
    else if (r3) {
      noter("collecteur", (c) => ({
        echec: true,
        refus: [
          ...c.refus,
          { code: "dossier_insuffisant", raison: r3.raison ?? "dossier insuffisant" },
        ],
        erreursSchema: r3.diagnostic ? [...c.erreursSchema, r3.diagnostic] : c.erreursSchema,
      }));
    }
    if (arret === null && faits === null) {
      faits = faitsExemple(maintenant);
      noter("redacteur", () => ({ entreeExemple: true, notes: ["faits d'exemple (R3 en échec)"] }));
    }
  }

  // R4 — rédacteur
  let article: ArticleRedige | null = null;
  if (arret === null && brief && faits) {
    const r4 = await jouer("redacteur", () =>
      redigerArticle(
        {
          brief: brief!.brief,
          structure: brief!.structure,
          faits: faits!,
          maintenant,
          ...(ports.consignes ? { consignes: ports.consignes } : {}),
        },
        ports.appel,
        compteur,
      ),
    );
    if (r4?.verdict === "redige") {
      article = r4.article;
      if (r4.problemes.length > 0) {
        noter("redacteur", (c) => ({
          echec: true,
          notes: [
            ...c.notes,
            ...r4.problemes.map(
              (p) => `correction demandée (non jouée) : [${String(p.section)}] ${p.probleme}`,
            ),
          ],
        }));
      }
    } else if (r4) {
      noter("redacteur", (c) => ({
        echec: true,
        erreursSchema: [...c.erreursSchema, r4.diagnostic ?? r4.raison],
      }));
    }
    if (arret === null && article === null) {
      article = articleExemple(titre);
      noter("expert", () => ({ entreeExemple: true, notes: ["article d'exemple (R4 en échec)"] }));
    }
  }

  // R5 — expert
  if (arret === null && brief && article) {
    const r5 = await jouer("expert", () =>
      critiquerArticle(
        {
          titre: brief!.structure.h1,
          lecteur: brief!.structure.lecteur,
          secteur: brief!.structure.lecteur.metier,
          directAnswer: article!.directAnswer,
          bodyHtml: article!.bodyHtml,
          faq: article!.faq,
          types: brief!.structure.planHn.map((p) => p.type),
          gabarit: brief!.structure.gabaritCible,
          ...(ports.consignes ? { consignes: ports.consignes } : {}),
        },
        ports.appel,
        compteur,
      ),
    );
    if (r5?.verdict === "illisible") {
      noter("expert", (c) => ({
        echec: true,
        erreursSchema: [...c.erreursSchema, r5.diagnostic ?? r5.raison],
      }));
    } else if (r5 && r5.verdict !== "ok") {
      noter("expert", (c) => ({
        echec: true,
        refus: r5.codeRefus
          ? [...c.refus, { code: r5.codeRefus, raison: `verdict ${r5.verdict}` }]
          : c.refus,
        notes: [
          ...c.notes,
          ...r5.corrections.map(
            (x) => `correction demandée (non jouée) : [${String(x.section)}] ${x.probleme}`,
          ),
        ],
      }));
    }
  }

  // R6 — vérificateur
  if (arret === null && brief && article && faits) {
    const r6 = await jouer("verificateur", () =>
      verifierFaits(
        {
          directAnswer: article!.directAnswer,
          bodyHtml: article!.bodyHtml,
          faq: article!.faq,
          faits: faits!,
          testerLien: ports.testerLien,
        },
        ports.appel,
        compteur,
      ),
    );
    if (r6?.verdict === "illisible") {
      noter("verificateur", (c) => ({
        echec: true,
        erreursSchema: [...c.erreursSchema, r6.diagnostic ?? r6.raison],
      }));
    } else if (r6 && r6.verdict !== "verifie") {
      noter("verificateur", (c) => ({
        echec: true,
        refus: r6.codeRefus
          ? [...c.refus, { code: r6.codeRefus, raison: `verdict ${r6.verdict}` }]
          : c.refus,
        notes: [
          ...c.notes,
          ...r6.corrections.map(
            (x) => `correction demandée (non jouée) : [${String(x.section)}] ${x.probleme}`,
          ),
        ],
      }));
    }
  }

  // R7 — éditeur
  if (arret === null && brief && article && faits) {
    const r7 = await jouer("editeur", () =>
      editerForme(
        {
          brief: brief!.brief,
          structure: brief!.structure,
          faits: faits!,
          maintenant,
          ...(ports.consignes ? { consignes: ports.consignes } : {}),
          article: article!,
        },
        ports.appel,
        compteur,
      ),
    );
    if (r7?.verdict === "illisible") {
      noter("editeur", (c) => ({
        echec: true,
        erreursSchema: [...c.erreursSchema, r7.diagnostic ?? r7.raison],
      }));
    } else if (r7) {
      if (r7.motifRejet)
        noter("editeur", (c) => ({
          echec: true,
          notes: [...c.notes, `édition rejetée : ${r7.motifRejet}`],
        }));
      for (const x of [...r7.renvoiR4, ...r7.problemesResiduels]) {
        noter("editeur", (c) => ({
          notes: [...c.notes, `renvoi à R4 (non joué) : [${String(x.section)}] ${x.probleme}`],
        }));
      }
    }
  }

  const enDefaut = [...constats.entries()].filter(([, c]) => c.echec).map(([r]) => r);
  const issue: Record<string, unknown> =
    arret !== null
      ? { mode: "tous-les-roles", issue: "arret_plafond", detail: arret, roles_en_defaut: enDefaut }
      : {
          mode: "tous-les-roles",
          issue: enDefaut.length === 0 ? "a_relire" : "a_relire_avec_defauts",
          roles_en_defaut: enDefaut,
          note: "chaîne enchaînée directement (une passe, sans réécriture) ; porte neutre",
          ...(article ? { article } : {}),
        };
  return { constats, issue };
}

// ─────────────────────────────────────────────────────────────────────────────────────────────
// Exécution
// ─────────────────────────────────────────────────────────────────────────────────────────────

const INTERRUPTEURS = [
  "CONTENT_CHAINE_EDITORIALE",
  ...ORDRE_ROLES.map((r) => `CONTENT_CHAINE_ROLE_${r.toUpperCase()}`),
];

export async function executerRepetition(
  options: OptionsRepetition,
  deps: DepsRepetition = {},
): Promise<RapportRepetition> {
  const env = deps.env ?? process.env;
  const raisons = verifierEnvironnement(env, options);
  if (raisons.length > 0) throw new RefusDemarrage(raisons);

  const maintenant = deps.maintenant ?? (() => new Date());
  const sujet = trouverSujet(options.titre);
  const titre: TitreRepetition = { question: sujet.question, motCle: sujet.motCle };
  const base: AppelBrut =
    deps.appelBase ?? (options.simuler ? creerFauxModele(titre, maintenant) : creerAppelReel(env));
  const enr = creerEnregistreur(base, options.plafondUsd);
  const memoire: Memoire = { refus: [], journal: [], deposes: [] };
  const ports = creerPortsMemoire(enr.appel, memoire, {
    maintenant,
    sansReseau: options.sansReseau || options.simuler,
    ...(deps.testerLien ? { testerLien: deps.testerLien } : {}),
    env,
  });
  const contenuId = `repetition-${sujet.id}`;
  const besoin = besoinRepetition(sujet, contenuId);

  // Interrupteurs de la chaîne : posés pour CE processus seulement, rendus à la sortie.
  const avant = new Map(INTERRUPTEURS.map((k) => [k, process.env[k]]));
  for (const k of INTERRUPTEURS) process.env[k] = "true";
  let constats = new Map<RoleChaine, Constat>();
  let issue: Record<string, unknown>;
  try {
    if (options.tousLesRoles) {
      const r = await chaineDirecte({ besoin, ports, titre });
      constats = r.constats;
      issue = r.issue;
    } else {
      const resultat = await lancerContenu(besoin, ports);
      issue = { mode: "normal", ...resumeIssue(resultat) };
      for (const l of memoire.refus) {
        if (l.role === "porte" || l.role === "orchestrateur") continue;
        const c = constats.get(l.role) ?? constatVide();
        const schema = (l.preuve ?? "").includes("erreur") && /schéma|json/i.test(l.preuve ?? "");
        constats.set(l.role, {
          ...c,
          echec: true,
          refus: [...c.refus, { code: l.code, raison: masquer(l.raison) }],
          erreursSchema: schema && l.preuve ? [...c.erreursSchema, l.preuve] : c.erreursSchema,
        });
      }
      if (resultat.issue === "abandonne") {
        issue = {
          ...issue,
          refus_enregistres: memoire.refus.map((l) => ({
            role: l.role,
            code: l.code,
            raison: masquer(l.raison),
          })),
        };
      }
    }
  } catch (e) {
    issue = {
      mode: options.tousLesRoles ? "tous-les-roles" : "normal",
      issue: "exception",
      detail: masquer(e instanceof Error ? e.message : String(e)),
    };
  } finally {
    for (const [k, v] of avant) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  }

  const roles = ORDRE_ROLES.map((r) => rapportDuRole(r, enr.appels, constats.get(r)));
  const rapport: RapportRepetition = {
    version: 1,
    date: maintenant().toISOString(),
    mode: options.tousLesRoles ? "tous-les-roles" : "normal",
    simule: options.simuler,
    titre: { id: sujet.id, question: sujet.question, motCle: sujet.motCle },
    roles,
    porte: {
      jouee: false,
      note: "porte qualité non jouée (graphe d'import Prisma) : porte neutre, aucun critère évalué",
    },
    total: {
      cout_usd: arrondi(enr.cumulUsd()),
      duree_ms: somme(enr.appels.map((a) => a.duree_ms)),
      appels: enr.appels.length,
      plafond_usd: options.plafondUsd,
      plafond_atteint: enr.plafondAtteint() || issueArretPlafond(issue),
    },
    issue,
    journal: memoire.journal.map(
      (j) => `${j.etat} (${arrondi(j.coutUsd)} $)${j.detail ? ` — ${j.detail}` : ""}`,
    ),
  };
  // Dernier filet : aucune chaîne du rapport (issue, journal, refus, erreurs) ne porte une clé.
  return JSON.parse(masquer(JSON.stringify(rapport))) as RapportRepetition;
}

/** Arrêt « plafond » venant de CompteurCout (3 $ par contenu, plafond d'un rôle) ou de l'enregistreur. */
function issueArretPlafond(issue: Record<string, unknown>): boolean {
  return (
    issue.issue === "arret_plafond" ||
    (issue.issue === "abandonne" && issue.code === "plafond_atteint")
  );
}

export function nomFichierParDefaut(maintenant: Date): string {
  return `repetition-${maintenant.toISOString().slice(0, 19).replace(/:/g, "")}.json`;
}

export async function main(
  argv: ReadonlyArray<string>,
  deps: DepsRepetition & { readonly ecrireStdout?: (s: string) => void } = {},
): Promise<number> {
  const ecrireStdout = deps.ecrireStdout ?? ((s: string) => void process.stdout.write(s));
  // Drapeau « wx » : jamais d'écrasement, même d'un fichier apparu depuis la lecture des arguments.
  const ecrireFichier =
    deps.ecrireFichier ??
    ((c: string, s: string) => writeFileSync(c, s, { encoding: "utf8", flag: "wx" }));
  try {
    const options = lireArguments(argv);
    const rapport = await executerRepetition(options, deps);
    const json = `${JSON.stringify(rapport, null, 2)}\n`;
    ecrireStdout(json); // le rapport est d'abord sur stdout : il survit à un échec d'écriture
    ecrireFichier(options.sortie ?? nomFichierParDefaut(new Date(rapport.date)), json);
    return 0;
  } catch (e) {
    const m = e instanceof Error ? e.message : String(e);
    process.stderr.write(`${masquer(m)}\n`);
    return 1;
  }
}

if (process.argv[1] !== undefined && /repetition-chaine\.(?:ts|mjs|js)$/.test(process.argv[1])) {
  void main(process.argv.slice(2)).then((code) => process.exit(code));
}
