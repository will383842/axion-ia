/**
 * R12 — contrôles de la CI et accessibilité lus dans l'outil : STATUTS et COMPTEURS seulement.
 * ÉTEINT par défaut : seul `SEO_CONTROLES_CI="true"` (exact) déclenche une lecture.
 *
 * Quatre lignes datées : Lighthouse après mise en ligne (job `lhci` de `lighthouse-prod.yml`),
 * axe-core nocturne (`nightly.yml`), liens cassés (lychee, `liens-casses.yml`) et Sentry « nouvelle
 * erreur sur la release en service ». Lecture SEULE :
 * - GitHub : API publique des runs, des jobs et des annotations (le dépôt est public ; le jeton
 *   `GITHUB_READ_TOKEN`, s'il est posé, n'achète que du quota). Jamais d'artefact recopié, jamais le
 *   texte d'une annotation ni d'un journal : des nombres. Le nombre de liens cassés est lu dans une
 *   annotation de forme FIXE écrite par `liens-casses.yml` ; toute autre annotation est comptée, pas lue.
 * - Sentry : `SENTRY_READ_TOKEN` (seul nom lu ici ; sa valeur est posée par `coolify-poser-variable.yml`,
 *   au besoin depuis le secret `SENTRY_AUTH_TOKEN`) et `SENTRY_ORG_SLUG` ; seulement le NOMBRE d'erreurs
 *   vues pour la première fois sur la release.
 * Ni jeton, ni URL, ni contenu ne sortent de ce module. Une lecture impossible donne « indisponible »,
 * jamais un vert ni un zéro.
 */

export type CleControle = "lhci" | "axe" | "lychee" | "sentry";
export type EtatControle = "ok" | "echec" | "indisponible";

export interface LigneControle {
  readonly cle: CleControle;
  readonly titre: string;
  readonly etat: EtatControle;
  /** Fin du passage lu (GitHub) ou heure du relevé (Sentry), ISO ; `null` si rien n'a été lu. */
  readonly date: string | null;
  /** Commit du passage (7 caractères), `null` si inconnu. */
  readonly sha: string | null;
  /** Une phrase, sans aucun contenu recopié (jamais vide). */
  readonly constat: string;
}

type Env = Readonly<Record<string, string | undefined>>;
type Fetcheur = (url: string, init: RequestInit) => Promise<Response>;

export interface Dependances {
  readonly fetch: Fetcheur;
  readonly env: Env;
  readonly maintenant: Date;
}

const HOTE_GITHUB = "https://api.github.com";
const DEPOT_PAR_DEFAUT = "will383842/axion-ia";
const DELAI_MS = 8_000;
/** Runs relus au plus pour trouver un passage où le job a vraiment tourné (lhci est sauté sans mise en ligne). */
const RUNS_MAX = 6;
/** Au-delà, Sentry n'est pas relu page par page : « 100 ou plus ». */
const SENTRY_PAR_PAGE = 100;

interface ControleGitHub {
  readonly cle: Exclude<CleControle, "sentry">;
  readonly titre: string;
  readonly workflow: string;
  /** Début du nom du job (les noms portent parfois un détail entre parenthèses). */
  readonly job: string;
  /** Sa réussite ne dit rien sans le nombre de liens cassés de son annotation. */
  readonly compteLiens?: boolean;
  /** Le commit du passage n'est pas celui mesuré : ne pas l'afficher. */
  readonly sansCommit?: boolean;
}

export const CONTROLES_GITHUB: ReadonlyArray<ControleGitHub> = [
  {
    cle: "lhci",
    titre: "Lighthouse sur le site en ligne",
    workflow: "lighthouse-prod.yml",
    job: "Lighthouse CI post-deploy",
    // Workflow à heures fixes : son commit est celui de `main`, pas celui que la prod servait.
    sansCommit: true,
  },
  {
    cle: "axe",
    titre: "Accessibilité (axe-core, chaque nuit)",
    workflow: "nightly.yml",
    job: "A11y axe-core",
  },
  {
    cle: "lychee",
    titre: "Liens cassés (lychee, chaque semaine)",
    workflow: "liens-casses.yml",
    job: "Liens cassés",
    compteLiens: true,
  },
];

export const TITRE_SENTRY = "Erreurs nouvelles sur la version en ligne (Sentry)";

const chaine = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const court = (sha: string | null): string | null => (sha === null ? null : sha.slice(0, 7));
const pluriel = (n: number, mot: string): string => `${String(n)} ${mot}${n > 1 ? "s" : ""}`;

async function lireJson(
  deps: Dependances,
  url: string,
  enTetes: Record<string, string>,
): Promise<{ ok: true; corps: unknown } | { ok: false; motif: string }> {
  let r: Response;
  try {
    r = await deps.fetch(url, {
      headers: enTetes,
      signal: AbortSignal.timeout(DELAI_MS),
      cache: "no-store",
    });
  } catch {
    return { ok: false, motif: "le service n'a pas répondu" };
  }
  if (r.status === 404) return { ok: false, motif: "source introuvable" };
  // GitHub rend 403 pour un quota épuisé COMME pour un droit manquant : ses en-têtes les séparent.
  const quota =
    r.status === 429 ||
    (r.status === 403 &&
      (r.headers.get("x-ratelimit-remaining") === "0" || r.headers.has("retry-after")));
  if (quota) return { ok: false, motif: "quota de lecture épuisé" };
  if (r.status === 401 || r.status === 403) {
    return { ok: false, motif: "accès refusé par le service (jeton ou droits à vérifier)" };
  }
  if (!r.ok) return { ok: false, motif: `réponse HTTP ${String(r.status)}` };
  try {
    return { ok: true, corps: (await r.json()) as unknown };
  } catch {
    return { ok: false, motif: "réponse illisible" };
  }
}

function enTetesGitHub(env: Env): Record<string, string> {
  const jeton = env["GITHUB_READ_TOKEN"]?.trim();
  return {
    ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}),
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
  };
}

/** Annotation écrite par `liens-casses.yml` (étape « Compter les liens cassés »). */
const COMPTE_LIENS =
  /^liens-casses=(\d{1,7}) adresses=(\d{1,7}) pages=(\d{1,7}) pages-en-erreur=(\d{1,7}) refus=(\d{1,7}) delais=(\d{1,7})$/;

export interface CompteLiens {
  readonly casses: number;
  readonly adresses: number;
  readonly pages: number;
  readonly pagesEnErreur: number;
  readonly refus: number;
  readonly delais: number;
}

/** Compte de liens cassés d'un message d'annotation ; `null` si ce n'est pas exactement la forme attendue. */
export function lireCompteLiens(message: unknown): CompteLiens | null {
  const m = typeof message === "string" ? COMPTE_LIENS.exec(message.trim()) : null;
  if (!m) return null;
  return {
    casses: Number(m[1]),
    adresses: Number(m[2]),
    pages: Number(m[3]),
    pagesEnErreur: Number(m[4]),
    refus: Number(m[5]),
    delais: Number(m[6]),
  };
}

const accord = (n: number, un: string, plusieurs: string): string =>
  `${String(n)} ${n > 1 ? plusieurs : un}`;

function constatLiens(c: CompteLiens): string {
  const parties = [
    `${c.casses === 0 ? "Aucun lien cassé" : accord(c.casses, "lien cassé", "liens cassés")} sur ${accord(c.adresses, "adresse trouvée", "adresses trouvées")} dans ${pluriel(c.pages, "page")}`,
  ];
  if (c.pagesEnErreur > 0) {
    parties.push(
      accord(c.pagesEnErreur, "page du plan ne répond pas", "pages du plan ne répondent pas"),
    );
  }
  if (c.refus > 0) {
    parties.push(
      `${accord(c.refus, "lien refusé", "liens refusés")} par un autre site, à ouvrir à la main`,
    );
  }
  if (c.delais > 0)
    parties.push(
      accord(c.delais, "adresse non vérifiée (trop lente)", "adresses non vérifiées (trop lentes)"),
    );
  return `${parties.join(" ; ")}.`;
}

interface JobGitHub {
  readonly id?: unknown;
  readonly name?: unknown;
  readonly conclusion?: unknown;
  readonly completed_at?: unknown;
  readonly head_sha?: unknown;
  readonly steps?: unknown;
}

const indisponible = (c: { cle: CleControle; titre: string }, constat: string): LigneControle => ({
  cle: c.cle,
  titre: c.titre,
  etat: "indisponible",
  date: null,
  sha: null,
  constat,
});

/** Un contrôle GitHub : dernier passage où le job a tourné (ni sauté ni en cours), puis ses annotations. */
export async function releverControleGitHub(
  c: ControleGitHub,
  deps: Dependances,
): Promise<LigneControle> {
  const depot = deps.env["GITHUB_REPOSITORY"] || DEPOT_PAR_DEFAUT;
  const enTetes = enTetesGitHub(deps.env);
  const runs = await lireJson(
    deps,
    `${HOTE_GITHUB}/repos/${depot}/actions/workflows/${c.workflow}/runs?branch=main&status=completed&per_page=${String(RUNS_MAX)}`,
    enTetes,
  );
  if (!runs.ok) {
    return runs.motif === "source introuvable"
      ? indisponible(c, "Non branché : ce contrôle n'existe pas dans le dépôt.")
      : indisponible(c, `Passages non lus : ${runs.motif}.`);
  }
  const liste = (runs.corps as { workflow_runs?: unknown }).workflow_runs;
  if (!Array.isArray(liste) || liste.length === 0) {
    return indisponible(c, "Aucun passage terminé trouvé.");
  }
  let job: JobGitHub | null = null;
  for (const run of liste.slice(0, RUNS_MAX) as Array<{ id?: unknown }>) {
    if (typeof run.id !== "number") continue;
    const jobs = await lireJson(
      deps,
      `${HOTE_GITHUB}/repos/${depot}/actions/runs/${String(run.id)}/jobs?per_page=100`,
      enTetes,
    );
    if (!jobs.ok) return indisponible(c, `Passage non lu : ${jobs.motif}.`);
    const tous = (jobs.corps as { jobs?: unknown }).jobs;
    const trouve = (Array.isArray(tous) ? (tous as JobGitHub[]) : []).find(
      (j) =>
        chaine(j.name)?.startsWith(c.job) === true &&
        chaine(j.conclusion) !== null &&
        j.conclusion !== "skipped",
    );
    if (trouve) {
      job = trouve;
      break;
    }
  }
  if (job === null) {
    return indisponible(
      c,
      `Le contrôle n'a pas tourné sur les ${String(RUNS_MAX)} derniers passages.`,
    );
  }
  const conclusion = chaine(job.conclusion) ?? "";
  const date = chaine(job.completed_at);
  const sha = c.sansCommit ? null : court(chaine(job.head_sha));
  const etapes = Array.isArray(job.steps) ? (job.steps as Array<{ conclusion?: unknown }>) : [];
  const etapesEnEchec = etapes.filter((s) => s.conclusion === "failure").length;

  // Compteurs d'annotations (le job EST le check run) : niveaux seulement, jamais le texte.
  let compteurs = "annotations non lues";
  let liens: CompteLiens | null = null;
  if (typeof job.id === "number") {
    const a = await lireJson(
      deps,
      `${HOTE_GITHUB}/repos/${depot}/check-runs/${String(job.id)}/annotations?per_page=100`,
      enTetes,
    );
    if (a.ok && Array.isArray(a.corps)) {
      if (c.compteLiens) {
        for (const x of a.corps as Array<{ message?: unknown }>)
          liens ??= lireCompteLiens(x.message);
      }
      const niveaux = (a.corps as Array<{ annotation_level?: unknown }>).map(
        (x) => x.annotation_level,
      );
      const erreurs = niveaux.filter((n) => n === "failure").length;
      const avertissements = niveaux.filter((n) => n === "warning").length;
      compteurs = `${pluriel(erreurs, "erreur")}, ${pluriel(avertissements, "avertissement")} signalé${avertissements + erreurs > 1 ? "s" : ""}`;
    }
  }
  const echecs = etapesEnEchec > 0 ? `, ${pluriel(etapesEnEchec, "étape")} en échec` : "";

  if (conclusion === "success" && c.compteLiens) {
    const base = { cle: c.cle, titre: c.titre, date, sha };
    // Réussi mais sans compte (passage d'avant ce compte, annotation illisible) : on ne sait pas.
    if (liens === null) {
      return {
        ...base,
        etat: "indisponible",
        constat: "Passage terminé, mais le nombre de liens cassés n'a pas pu être lu.",
      };
    }
    return {
      ...base,
      etat: liens.casses > 0 || liens.pagesEnErreur > 0 ? "echec" : "ok",
      constat: constatLiens(liens),
    };
  }
  if (conclusion === "success") {
    return {
      cle: c.cle,
      titre: c.titre,
      etat: "ok",
      date,
      sha,
      constat: `Réussi ; ${compteurs}.`,
    };
  }
  if (conclusion === "failure" || conclusion === "timed_out") {
    return {
      cle: c.cle,
      titre: c.titre,
      etat: "echec",
      date,
      sha,
      constat: `${conclusion === "timed_out" ? "Délai dépassé" : "En échec"}${echecs} ; ${compteurs}.${c.compteLiens ? " Les liens n'ont pas été contrôlés." : ""}`,
    };
  }
  return {
    cle: c.cle,
    titre: c.titre,
    etat: "indisponible",
    date,
    sha,
    constat: `Dernier passage sans verdict (${conclusion === "cancelled" ? "annulé" : "issue inconnue"}).`,
  };
}

/** Sentry : nombre d'erreurs vues pour la première fois sur la release en service (SHA du commit). */
export async function releverSentryRelease(deps: Dependances): Promise<LigneControle> {
  const c = { cle: "sentry" as const, titre: TITRE_SENTRY };
  const jeton = deps.env["SENTRY_READ_TOKEN"]?.trim();
  const org = deps.env["SENTRY_ORG_SLUG"]?.trim();
  // L'image de production ne porte le SHA au runtime que dans `SENTRY_RELEASE` (Dockerfile, étage
  // runner) ; `BUILD_SHA` n'existe qu'à la construction.
  const release = deps.env["SENTRY_RELEASE"]?.trim() || deps.env["BUILD_SHA"]?.trim();
  if (!jeton) return indisponible(c, "Non branché : le jeton de lecture Sentry n'est pas posé.");
  if (!org) return indisponible(c, "Non branché : l'organisation Sentry n'est pas renseignée.");
  if (!release || release === "dev") {
    return indisponible(c, "Non branché : la version en ligne est inconnue.");
  }
  const hote = (deps.env["SENTRY_API_URL"]?.trim() || "https://sentry.io").replace(/\/+$/, "");
  const requete = encodeURIComponent(`firstRelease:${release}`);
  const r = await lireJson(
    deps,
    `${hote}/api/0/organizations/${encodeURIComponent(org)}/issues/?query=${requete}&statsPeriod=14d&per_page=${String(SENTRY_PAR_PAGE)}`,
    { Authorization: `Bearer ${jeton}`, Accept: "application/json" },
  );
  if (!r.ok) return indisponible(c, `Sentry non lu : ${r.motif}.`);
  if (!Array.isArray(r.corps)) return indisponible(c, "Sentry non lu : réponse illisible.");
  const n = r.corps.length;
  const base = {
    cle: c.cle,
    titre: c.titre,
    date: deps.maintenant.toISOString(),
    sha: court(release),
  };
  if (n === 0) return { ...base, etat: "ok", constat: "Aucune erreur nouvelle sur cette version." };
  return {
    ...base,
    etat: "echec",
    constat:
      n >= SENTRY_PAR_PAGE
        ? `${String(SENTRY_PAR_PAGE)} erreurs nouvelles ou plus sur cette version.`
        : `${String(n)} ${n > 1 ? "erreurs nouvelles" : "erreur nouvelle"} sur cette version.`,
  };
}

/** Les quatre lignes, dans l'ordre d'affichage. Ne lève jamais. */
export async function releverControlesCi(deps: Dependances): Promise<ReadonlyArray<LigneControle>> {
  const lignes = await Promise.all([
    ...CONTROLES_GITHUB.map((c) =>
      releverControleGitHub(c, deps).catch(() => indisponible(c, "Lecture impossible.")),
    ),
    releverSentryRelease(deps).catch(() =>
      indisponible({ cle: "sentry", titre: TITRE_SENTRY }, "Lecture impossible."),
    ),
  ]);
  return lignes;
}

/** Relevé gardé 30 min en mémoire : la lecture anonyme de GitHub est limitée à 60 requêtes par heure. */
const DUREE_CACHE_MS = 30 * 60 * 1000;
let cache: { readonly le: number; readonly lignes: ReadonlyArray<LigneControle> } | null = null;

export async function lireControlesCi(
  deps: Dependances = { fetch, env: process.env, maintenant: new Date() },
): Promise<ReadonlyArray<LigneControle>> {
  // Drapeau éteint : aucune lecture, aucune ligne (l'écran dit « non branché »).
  if (deps.env["SEO_CONTROLES_CI"] !== "true") return [];
  const t = deps.maintenant.getTime();
  if (cache !== null && t - cache.le < DUREE_CACHE_MS) return cache.lignes;
  const lignes = await releverControlesCi(deps);
  cache = { le: t, lignes };
  return lignes;
}

/** Pour les tests. */
export function viderCacheControlesCi(): void {
  cache = null;
}
