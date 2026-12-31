/**
 * Les mises en ligne ratées, pour « Alertes ops » : **une alerte par panne**.
 *
 * Deux sources, car aucune ne suffit :
 *  - les passages GitHub du workflow de mise en ligne : eux seuls voient un échec
 *    AVANT Coolify (créneau, types, construction de l'image) ;
 *  - l'historique Coolify de l'application : un redéploiement lancé hors GitHub.
 *    ⚠️ `/api/v1/deployments` ne rend que les déploiements en cours ou en file,
 *    jamais un échec passé : l'historique est par application.
 *
 * Une panne commence au premier passage qui n'a pas mis le site en ligne et se
 * termine au premier passage suivant qui l'a réellement envoyé. Un passage
 * « réussi » qui a tout sauté ne compte pas.
 *
 * Ne lève jamais : une lecture impossible est rendue dans `err`.
 */
import { jetonDeLecture } from "./etat";

export const JOB_SITE = "Trigger Coolify deploy";
export const JOB_WORKER = "Mise en ligne du worker (après le site)";
export const ETAPE_ENVOI = "POST /api/v1/deploy";

const DEPOT_PAR_DEFAUT = "will383842/axion-ia";
const WORKFLOW = "deploy-coolify.yml";
const DELAI_MS = 5_000;
const FENETRE_MS = 7 * 24 * 60 * 60 * 1000;
/** Passages en échec détaillés, les plus récents d'abord (quota GitHub). */
const ECHECS_LUS = 10;
/** Un passage plus court n'a rien pu mettre en ligne : inutile de lire son détail. */
const DUREE_MIN_MS = 5 * 60_000;
const CANDIDATS_MAX = 6;
/** La recherche d'un retour avance jour par jour : GitHub ne rend que 1 000 résultats par requête. */
const TRANCHE_MS = 24 * 60 * 60_000;
const PAR_PAGE = 100;
const PAGES_MAX = 10;

export interface AlerteMiseEnLigne {
  severity: "critical" | "warning" | "info";
  title: string;
  detail: string;
  url: string | null;
  createdAt: string | null;
}

export interface LectureMisesEnLigne {
  alerts: AlerteMiseEnLigne[];
  err: string | null;
  /** Ce qui n'a pas été lu, à dire à l'écran. */
  limite: string | null;
  /** Commits déjà signalés, pour ne pas les répéter depuis Coolify. */
  commits: string[];
}

interface Run {
  id: number;
  head_sha: string;
  created_at: string;
  run_started_at?: string;
  updated_at: string;
  html_url: string;
}

interface Job {
  name: string;
  conclusion: string | null;
  steps?: Array<{ name: string; conclusion: string | null }>;
}

type Genre = "rate" | "worker" | "controle" | "inconnu";

const date = (iso: string): string =>
  new Date(iso).toLocaleString("fr-FR", { timeZone: "Europe/Paris" });

/** Le détail d'un passage terminé ne change plus (la clé suit une relance). */
const memoire = new Map<string, Job[]>();

/** Une relecture complète coûte une vingtaine d'appels : gardée deux minutes. */
const GARDE_MS = 2 * 60_000;
let derniere: { le: number; lecture: LectureMisesEnLigne } | null = null;

export function viderMemoire(): void {
  memoire.clear();
  derniere = null;
}

async function lire<T>(chemin: string, params: Record<string, string>): Promise<T> {
  const depot = process.env["GITHUB_REPOSITORY"] ?? DEPOT_PAR_DEFAUT;
  const jeton = jetonDeLecture();
  const requete = new URLSearchParams(params).toString();
  const res = await fetch(`https://api.github.com/repos/${depot}/actions/${chemin}?${requete}`, {
    headers: {
      ...(jeton === null ? {} : { Authorization: `Bearer ${jeton.valeur}` }),
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
    },
    signal: AbortSignal.timeout(DELAI_MS),
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** GitHub rend les plus récents d'abord ; la page demandée est remise dans l'ordre du temps. */
async function passages(
  conclusion: "failure" | "success",
  created: string,
  parPage: number,
  page = 1,
): Promise<{ total: number; runs: Run[] }> {
  const corps = await lire<{ total_count?: number; workflow_runs?: Run[] }>(
    `workflows/${WORKFLOW}/runs`,
    { status: conclusion, created, per_page: String(parPage), page: String(page) },
  );
  if (!Array.isArray(corps.workflow_runs)) throw new Error("réponse illisible");
  const runs = [...corps.workflow_runs].sort((a, b) => a.created_at.localeCompare(b.created_at));
  return { total: corps.total_count ?? runs.length, runs };
}

/** `null` : détail illisible. */
async function jobsDe(run: Run): Promise<Job[] | null> {
  const cle = `${run.id}:${run.updated_at}`;
  const connu = memoire.get(cle);
  if (connu) return connu;
  try {
    const { jobs } = await lire<{ jobs?: Job[] }>(`runs/${run.id}/jobs`, { per_page: "50" });
    if (!Array.isArray(jobs)) return null;
    if (memoire.size >= 200) memoire.clear();
    memoire.set(cle, jobs);
    return jobs;
  } catch {
    return null;
  }
}

function siteEnvoye(jobs: Job[]): boolean {
  const site = jobs.find((j) => j.name === JOB_SITE);
  return (
    site?.conclusion === "success" &&
    (site.steps ?? []).some((s) => s.name === ETAPE_ENVOI && s.conclusion === "success")
  );
}

function genreDe(jobs: Job[] | null): Genre {
  if (jobs === null) return "inconnu";
  if (!siteEnvoye(jobs)) return "rate";
  const worker = jobs.find((j) => j.name === JOB_WORKER);
  return worker?.conclusion === "failure" ? "worker" : "controle";
}

function jobsEnEchec(jobs: Job[] | null): string {
  if (jobs === null) return "détail non lu";
  const noms = jobs.filter((j) => j.conclusion === "failure").map((j) => j.name);
  return noms.length > 0 ? `étape : ${noms.join(", ")}` : "étape non précisée";
}

const sansMillis = (t: number): string => new Date(t).toISOString().replace(/\.\d{3}Z$/, "Z");

/**
 * Le premier passage réussi après `de` (et avant `a`) dont les travaux satisfont `voulu`.
 * Lu du plus ancien au plus récent : la dernière page d'abord, tranche après tranche.
 */
async function premierSucces(
  de: Run,
  a: Run | undefined,
  maintenant: Date,
  voulu: (jobs: Job[]) => boolean,
): Promise<Run | null | "inconnu"> {
  const fin = a ? Date.parse(a.created_at) : maintenant.getTime();
  let essayes = 0;
  let pages = 0;
  try {
    for (let debut = Date.parse(de.created_at); debut < fin; debut += TRANCHE_MS) {
      const periode = `${sansMillis(debut)}..${sansMillis(Math.min(debut + TRANCHE_MS, fin))}`;
      const tete = await passages("success", periode, PAR_PAGE);
      const derniere_page = Math.ceil(tete.total / PAR_PAGE);
      for (let page = derniere_page; page >= 1; page--) {
        if (++pages > PAGES_MAX) return "inconnu";
        const { runs } = page === 1 ? tete : await passages("success", periode, PAR_PAGE, page);
        for (const r of runs) {
          const duree = Date.parse(r.updated_at) - Date.parse(r.run_started_at ?? r.created_at);
          if (duree < DUREE_MIN_MS) continue;
          if (++essayes > CANDIDATS_MAX) return "inconnu";
          const jobs = await jobsDe(r);
          if (jobs === null) return "inconnu";
          if (voulu(jobs)) return r;
        }
      }
    }
  } catch {
    return "inconnu";
  }
  return null;
}

const workerAJour = (jobs: Job[]): boolean =>
  siteEnvoye(jobs) && jobs.find((j) => j.name === JOB_WORKER)?.conclusion === "success";

interface Panne {
  echecs: Array<{ run: Run; jobs: Job[] | null }>;
  retabli: Run | null;
  incertain: boolean;
}

function alerteDePanne(p: Panne): AlerteMiseEnLigne {
  const premier = p.echecs[0]!;
  const dernier = p.echecs[p.echecs.length - 1]!;
  const combien =
    p.echecs.length > 1 ? `${p.echecs.length} passages en échec` : "1 passage en échec";
  const suite = p.retabli
    ? ` · rétablie le ${date(p.retabli.updated_at)}`
    : p.incertain
      ? " · retour non vérifié"
      : "";
  // Aucun détail lu : le site a pu être mis en ligne, on ne l'affirme pas en échec.
  const nonLu = p.echecs.every((e) => e.jobs === null);
  return {
    severity: p.retabli ? "info" : nonLu ? "warning" : "critical",
    title: p.retabli
      ? "Mise en ligne ratée, puis rétablie"
      : nonLu
        ? "Passage en échec, détail non lu"
        : "Mise en ligne en échec",
    detail: `${combien} depuis le ${date(premier.run.created_at)} · ${jobsEnEchec(dernier.jobs)} · commit ${dernier.run.head_sha.slice(0, 8)}${suite}`,
    url: dernier.run.html_url,
    createdAt: premier.run.created_at,
  };
}

/** `retabli` : mise à jour ultérieure du worker (sans objet pour un contrôle en échec). */
function alerteEnLigne(
  run: Run,
  genre: Genre,
  jobs: Job[] | null,
  retabli: Run | null | "inconnu",
): AlerteMiseEnLigne {
  const worker = genre === "worker";
  const referme = retabli !== null && retabli !== "inconnu" ? retabli : null;
  const suite = referme
    ? ` · rétabli le ${date(referme.updated_at)}`
    : retabli === "inconnu"
      ? " · retour non vérifié"
      : "";
  return {
    severity: !worker ? "warning" : referme ? "info" : "critical",
    title: !worker
      ? "Site en ligne, un contrôle a échoué"
      : referme
        ? "Worker non mis à jour, puis rétabli"
        : "Site en ligne, worker non mis à jour",
    detail: `le ${date(run.created_at)} · ${jobsEnEchec(jobs)} · commit ${run.head_sha.slice(0, 8)}${suite}`,
    url: run.html_url,
    createdAt: run.created_at,
  };
}

export async function lireAlertesMisesEnLigne(
  maintenant: Date = new Date(),
): Promise<LectureMisesEnLigne> {
  if (derniere && maintenant.getTime() - derniere.le < GARDE_MS) return derniere.lecture;
  const lecture = await relire(maintenant);
  if (lecture.err === null) derniere = { le: maintenant.getTime(), lecture };
  return lecture;
}

async function relire(maintenant: Date): Promise<LectureMisesEnLigne> {
  let echecs: { total: number; runs: Run[] };
  try {
    const depuis = new Date(maintenant.getTime() - FENETRE_MS).toISOString();
    echecs = await passages("failure", `>=${depuis}`, ECHECS_LUS);
  } catch (e) {
    return {
      alerts: [],
      err: e instanceof Error ? e.message : "unknown",
      limite: null,
      commits: [],
    };
  }

  // Lectures menées de front : à froid, la page attend quelques allers-retours, pas une vingtaine.
  const lus = await Promise.all(
    echecs.runs.map(async (run) => {
      const jobs = await jobsDe(run);
      return { run, jobs, genre: genreDe(jobs) };
    }),
  );
  const retours = await Promise.all(
    lus.map(({ run, genre }, i) => {
      if (genre === "worker") {
        const plusTard = lus.slice(i + 1).find((l) => l.jobs !== null && workerAJour(l.jobs));
        if (!plusTard) return premierSucces(run, undefined, maintenant, workerAJour);
        // Un succès a pu remettre le worker à jour avant cet échec ultérieur : il date le retour.
        return premierSucces(run, plusTard.run, maintenant, workerAJour).then((r) =>
          r === null || r === "inconnu" ? plusTard.run : r,
        );
      }
      if (genre === "controle") return Promise.resolve(null);
      return premierSucces(run, lus[i + 1]?.run, maintenant, siteEnvoye);
    }),
  );

  const alerts: AlerteMiseEnLigne[] = [];
  let panne: Panne | null = null;
  const clore = () => {
    if (panne) alerts.push(alerteDePanne(panne));
    panne = null;
  };

  for (const [i, { run, jobs, genre }] of lus.entries()) {
    const r = retours[i]!;
    if (genre === "controle" || genre === "worker") {
      // Le site a été envoyé par ce passage : la panne ouverte est finie.
      if (panne) panne.retabli = run;
      clore();
      alerts.push(alerteEnLigne(run, genre, jobs, r));
      continue;
    }
    panne ??= { echecs: [], retabli: null, incertain: false };
    panne.echecs.push({ run, jobs });
    if (r === "inconnu") panne.incertain = true;
    else if (r) {
      panne.retabli = r;
      panne.incertain = false;
      clore();
    }
  }
  clore();

  const nonLus = lus.filter((l) => l.jobs === null).length;
  const notes = [
    echecs.total > ECHECS_LUS
      ? `Seuls les ${ECHECS_LUS} derniers passages en échec sont lus, sur ${echecs.total} en 7 jours.`
      : null,
    nonLus > 0
      ? `Détail de ${nonLus} passage${nonLus > 1 ? "s" : ""} en échec non lu : lecture partielle.`
      : null,
    "Les passages annulés (remplacés ou trop longs) ne sont pas listés.",
  ];

  return {
    alerts,
    err: null,
    limite: notes.filter(Boolean).join(" "),
    // Un commit mis en ligne ne masque rien : son redéploiement raté chez Coolify doit se voir.
    commits: lus.filter((l) => l.genre === "rate").map((l) => l.run.head_sha),
  };
}

// ─── Historique Coolify de l'application ────────────────────────────────────

interface DeploiementCoolify {
  status: string;
  commit?: string;
  created_at: string;
  deployment_uuid?: string;
}

export async function lireAlertesCoolify(
  cible: { url: string; jeton: string; appUuid: string },
  commitsDejaSignales: readonly string[],
  maintenant: Date = new Date(),
): Promise<{ alerts: AlerteMiseEnLigne[]; err: string | null }> {
  try {
    const res = await fetch(
      `${cible.url}/api/v1/deployments/applications/${encodeURIComponent(cible.appUuid)}?skip=0&take=20`,
      {
        headers: { Authorization: `Bearer ${cible.jeton}`, Accept: "application/json" },
        signal: AbortSignal.timeout(DELAI_MS),
        cache: "no-store",
      },
    );
    if (!res.ok) return { alerts: [], err: `HTTP ${res.status}` };
    const corps = (await res.json()) as unknown;
    const c = corps as { deployments?: unknown; data?: unknown } | null;
    const liste = Array.isArray(corps) ? corps : (c?.deployments ?? c?.data);
    if (!Array.isArray(liste)) return { alerts: [], err: "réponse illisible" };

    const recents = (liste as DeploiementCoolify[])
      .filter((d) => Date.parse(d.created_at) >= maintenant.getTime() - FENETRE_MS)
      .sort((a, b) => a.created_at.localeCompare(b.created_at));
    const dejaDit = (commit: string | undefined) =>
      !!commit && commit.length >= 7 && commitsDejaSignales.some((c) => c.startsWith(commit));
    const lien = (d: DeploiementCoolify) =>
      d.deployment_uuid ? `${cible.url}/deployment/${d.deployment_uuid}` : cible.url;
    const court = (d: DeploiementCoolify) => (d.commit ?? "?").slice(0, 8);

    const alerts: AlerteMiseEnLigne[] = [];
    let panne: DeploiementCoolify[] = [];
    const clore = (retabli: DeploiementCoolify | null) => {
      const dernier = panne[panne.length - 1];
      if (dernier && !panne.every((d) => dejaDit(d.commit))) {
        alerts.push({
          severity: retabli ? "info" : "critical",
          title: retabli ? "Déploiement en échec, puis rétabli" : "Déploiement en échec",
          detail: `${panne.length} en échec depuis le ${date(panne[0]!.created_at)} · commit ${court(dernier)}${retabli ? ` · rétabli le ${date(retabli.created_at)}` : ""}`,
          url: lien(dernier),
          createdAt: panne[0]!.created_at,
        });
      }
      panne = [];
    };
    for (const d of recents) {
      if (d.status === "failed") panne.push(d);
      else if (d.status === "finished") clore(d);
      else if (d.status === "cancelled-by-user") {
        alerts.push({
          severity: "info",
          title: "Déploiement annulé",
          detail: `commit ${court(d)} · ${date(d.created_at)}`,
          url: lien(d),
          createdAt: d.created_at,
        });
      }
    }
    clore(null);
    return { alerts, err: null };
  } catch (e) {
    return { alerts: [], err: e instanceof Error ? e.message : "unknown" };
  }
}
