// Trace de redémarrage du conteneur worker (limite mémoire 1 Go).
//
// Objectif : savoir POURQUOI le worker redémarre, sans accès aux journaux du conteneur.
// - toutes les 10 s : une mesure (mémoire, files actives) dans le hash Redis `worker:trace` ;
// - à l'arrêt : un petit fichier écrit de façon SYNCHRONE dans os.tmpdir() ;
// - au démarrage suivant : un verdict tiré de ces traces, rangé dans la liste Redis
//   `worker:redemarrages` (20 au plus) et dans une ligne de journal.
//
// Règles de sûreté (verrouillées par `__tests__/trace-memoire.spec.ts`) :
// - on n'écrit JAMAIS de variable d'environnement, de message d'erreur, de pile ni de contenu de
//   rapport : seulement un verdict, un NOM d'erreur assaini et des nombres ;
// - aucune panne (Redis, disque, fichier illisible) ne remonte : la trace ne bloque ni le
//   démarrage, ni l'arrêt, ni le drain ;
// - aucun gestionnaire `uncaughtException` / `unhandledRejection` (le comportement du worker ne
//   change pas) : seulement `uncaughtExceptionMonitor`, qui observe sans rien modifier ;
// - arrêt par `WORKER_TRACE_DISABLED=true`, et éteinte aussi en test.

import {
  existsSync,
  openSync,
  readSync,
  closeSync,
  readFileSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import v8 from "node:v8";

export const CLE_TRACE = "worker:trace";
export const CLE_REDEMARRAGES = "worker:redemarrages";
export const INTERVALLE_MESURE_MS = 10_000;
export const EXPIRATION_TRACE_S = 7 * 24 * 3600;
export const EXPIRATION_REDEMARRAGES_S = 30 * 24 * 3600;
export const MAX_REDEMARRAGES = 20;
/** Au-delà de ce ratio (mémoire/limite) on parle de « proche de la limite ». */
export const SEUIL_PROCHE_LIMITE = 0.9;

const FICHIER_SORTIE = "axion-worker-sortie.json";
const FICHIER_RAPPORT = "axion-worker-rapport.json";
const DELAI_REDIS_MS = 2_000;

export type TypeVerdict =
  | "tas-plein"
  | "sortie-code"
  | "erreur-non-geree"
  | "tue-memoire-haute"
  | "tue-memoire-basse"
  | "sigterm"
  | "premier-demarrage";

export interface Mesure {
  /** ISO 8601. */
  t: string;
  rss: number;
  heapUsed: number;
  heapTotal: number;
  external: number;
  heapLimit: number;
  cgCourant: number | null;
  cgMax: number | null;
  /** Noms des files qui ont au moins un job en cours (aucun identifiant ni donnée de job). */
  files: string[];
}

export interface SortieFichier {
  code: number | null;
  erreur: string | null;
  signal: string | null;
  heure: string;
}

export interface Redemarrage {
  /** Heure du démarrage qui a posé le verdict. */
  t: string;
  type: TypeVerdict;
  /** Verdict en français, tel que journalisé. */
  verdict: string;
  /** Code de sortie ou nom d'erreur assaini, selon le type. */
  detail: string | null;
  /** Âge de la dernière trace Redis au moment du démarrage (secondes), null si aucune. */
  ageTraceS: number | null;
  mesure: Pick<Mesure, "rss" | "heapUsed" | "heapLimit" | "cgCourant" | "cgMax" | "files"> | null;
}

/** Sous-ensemble d'ioredis utilisé ici (facilite les doublures en test). */
export interface RedisTrace {
  hset(cle: string, valeurs: Record<string, string>): Promise<unknown>;
  hgetall(cle: string): Promise<Record<string, string> | null>;
  expire(cle: string, secondes: number): Promise<unknown>;
  del(cle: string): Promise<unknown>;
  lpush(cle: string, ...valeurs: string[]): Promise<unknown>;
  ltrim(cle: string, debut: number, fin: number): Promise<unknown>;
  lrange(cle: string, debut: number, fin: number): Promise<string[]>;
}

// ── Garde d'activation ────────────────────────────────────────────────────────────────────

export function traceActive(env: NodeJS.ProcessEnv = process.env): boolean {
  if (env["WORKER_TRACE_DISABLED"] === "true") return false;
  if (env["NODE_ENV"] === "test" || env["VITEST"]) return false;
  return true;
}

// ── Utilitaires purs ──────────────────────────────────────────────────────────────────────

/** Un nom d'erreur ne sort d'ici que s'il ressemble à un identifiant : jamais un message. */
export function assainirNomErreur(nom: unknown): string {
  return typeof nom === "string" && /^[A-Za-z][A-Za-z0-9_$.]{0,59}$/.test(nom) ? nom : "Error";
}

function nombre(v: unknown): number | null {
  if (typeof v === "string" && v.trim() !== "") {
    const n = Number(v);
    return Number.isFinite(n) ? n : null;
  }
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function lireCgroup(
  lire: (chemin: string) => string | null = (c) => {
    try {
      return readFileSync(c, "utf8");
    } catch {
      return null;
    }
  },
): { courant: number | null; max: number | null } {
  const courant = nombre(lire("/sys/fs/cgroup/memory.current")?.trim());
  const max = nombre(lire("/sys/fs/cgroup/memory.max")?.trim()); // « max » → null
  return { courant, max };
}

export function mesurer(files: string[] = []): Mesure {
  const m = process.memoryUsage();
  const cg = lireCgroup();
  return {
    t: new Date().toISOString(),
    rss: m.rss,
    heapUsed: m.heapUsed,
    heapTotal: m.heapTotal,
    external: m.external,
    heapLimit: v8.getHeapStatistics().heap_size_limit,
    cgCourant: cg.courant,
    cgMax: cg.max,
    files,
  };
}

export function mesureVersHash(m: Mesure): Record<string, string> {
  return {
    t: m.t,
    rss: String(m.rss),
    heapUsed: String(m.heapUsed),
    heapTotal: String(m.heapTotal),
    external: String(m.external),
    heapLimit: String(m.heapLimit),
    cgCourant: m.cgCourant === null ? "" : String(m.cgCourant),
    cgMax: m.cgMax === null ? "" : String(m.cgMax),
    files: m.files.join(","),
  };
}

export function hashVersMesure(h: Record<string, string> | null | undefined): Mesure | null {
  if (!h || !h["t"]) return null;
  const rss = nombre(h["rss"]);
  const heapUsed = nombre(h["heapUsed"]);
  const heapTotal = nombre(h["heapTotal"]);
  const external = nombre(h["external"]);
  const heapLimit = nombre(h["heapLimit"]);
  if (rss === null || heapUsed === null || heapTotal === null || external === null) return null;
  if (heapLimit === null || Number.isNaN(Date.parse(h["t"]))) return null;
  return {
    t: h["t"],
    rss,
    heapUsed,
    heapTotal,
    external,
    heapLimit,
    cgCourant: nombre(h["cgCourant"]),
    cgMax: nombre(h["cgMax"]),
    files: (h["files"] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[A-Za-z0-9:_.-]{1,80}$/.test(s)),
  };
}

export interface EntreeVerdict {
  sortie: SortieFichier | null;
  /** Le rapport fatal de Node existe et indique un tas V8 plein. */
  rapportTasPlein: boolean;
  /** Le rapport fatal de Node existe, quelle que soit sa cause. */
  rapportPresent: boolean;
  /** Un SIGTERM a été journalisé (fichier ou marqueur Redis). */
  sigterm: boolean;
  derniereMesure: Mesure | null;
}

export function libelleVerdict(type: TypeVerdict, detail: string | null): string {
  switch (type) {
    case "tas-plein":
      return "tas V8 plein";
    case "sortie-code":
      return `sortie avec code ${detail ?? "?"}`;
    case "erreur-non-geree":
      return `erreur non gérée (${detail ?? "Error"})`;
    case "tue-memoire-haute":
      return "tué sans trace, mémoire proche de la limite";
    case "tue-memoire-basse":
      return "tué sans trace, mémoire basse";
    case "sigterm":
      return "arrêt demandé (SIGTERM)";
    case "premier-demarrage":
      return "premier démarrage";
  }
}

function memoireProcheDeLaLimite(m: Mesure): boolean {
  if (m.cgCourant !== null && m.cgMax !== null && m.cgMax > 0) {
    return m.cgCourant / m.cgMax >= SEUIL_PROCHE_LIMITE;
  }
  // Sans cgroup lisible : tas V8 ou, à défaut, 1 Go (limite du conteneur) pour le RSS.
  return m.rss / 1_073_741_824 >= SEUIL_PROCHE_LIMITE;
}

export function calculerVerdict(e: EntreeVerdict): { type: TypeVerdict; detail: string | null } {
  if (e.rapportTasPlein) return { type: "tas-plein", detail: null };
  const m = e.derniereMesure;
  if (e.sigterm) return { type: "sigterm", detail: null };
  if (e.sortie?.erreur) return { type: "erreur-non-geree", detail: e.sortie.erreur };
  if (e.sortie && e.sortie.code !== null) {
    return { type: "sortie-code", detail: String(e.sortie.code) };
  }
  if (e.rapportPresent) return { type: "erreur-non-geree", detail: "ErreurFatale" };
  if (!m) return { type: "premier-demarrage", detail: null };
  // Aucune trace d'arrêt : le processus a disparu d'un coup (SIGKILL, OOM-killer du conteneur).
  if (m.heapLimit > 0 && m.heapUsed / m.heapLimit >= 0.92)
    return { type: "tas-plein", detail: null };
  return {
    type: memoireProcheDeLaLimite(m) ? "tue-memoire-haute" : "tue-memoire-basse",
    detail: null,
  };
}

// ── Fichiers d'arrêt ──────────────────────────────────────────────────────────────────────

const chemin = (nom: string) => join(tmpdir(), nom);

function ecrireSortieSync(s: SortieFichier): void {
  try {
    writeFileSync(chemin(FICHIER_SORTIE), JSON.stringify(s));
  } catch {
    /* avalé : la trace ne doit jamais gêner l'arrêt */
  }
}

function lireSortie(): SortieFichier | null {
  try {
    const brut = JSON.parse(readFileSync(chemin(FICHIER_SORTIE), "utf8")) as Record<
      string,
      unknown
    >;
    const code =
      typeof brut["code"] === "number" && Number.isFinite(brut["code"]) ? brut["code"] : null;
    const erreur = typeof brut["erreur"] === "string" ? assainirNomErreur(brut["erreur"]) : null;
    const signal =
      typeof brut["signal"] === "string" && /^SIG[A-Z0-9]{1,10}$/.test(brut["signal"])
        ? brut["signal"]
        : null;
    const heure = typeof brut["heure"] === "string" ? brut["heure"] : "";
    return { code, erreur, signal, heure };
  } catch {
    return null;
  }
}

/** Lit seulement l'en-tête du rapport (champ `event`) ; le contenu n'est jamais gardé. */
function lireRapport(): { present: boolean; tasPlein: boolean } {
  const f = chemin(FICHIER_RAPPORT);
  try {
    if (!existsSync(f)) return { present: false, tasPlein: false };
  } catch {
    return { present: false, tasPlein: false };
  }
  let tasPlein = false;
  try {
    const fd = openSync(f, "r");
    try {
      const tampon = Buffer.alloc(4096);
      const n = readSync(fd, tampon, 0, 4096, 0);
      tasPlein = /"event"\s*:\s*"[^"]*(heap out of memory|OOM|out of memory)/i.test(
        tampon.subarray(0, n).toString("utf8"),
      );
    } finally {
      closeSync(fd);
    }
  } catch {
    /* rapport illisible : présent, cause inconnue */
  }
  return { present: true, tasPlein };
}

function supprimerFichiers(): void {
  for (const nom of [FICHIER_SORTIE, FICHIER_RAPPORT]) {
    try {
      unlinkSync(chemin(nom));
    } catch {
      /* absent ou illisible */
    }
  }
}

// ── Rapport de diagnostic Node ────────────────────────────────────────────────────────────

/**
 * Active le rapport sur erreur fatale SEULEMENT si `excludeEnv` existe : un rapport contient
 * sinon les variables d'environnement (secrets). Rend l'état pour le journal.
 */
export function configurerRapport(
  rapport: Record<string, unknown> | undefined = process.report as unknown as
    Record<string, unknown> | undefined,
): "actif" | "inactif-sans-excludeEnv" | "inactif-indisponible" {
  try {
    if (!rapport) return "inactif-indisponible";
    if (!("excludeEnv" in rapport)) return "inactif-sans-excludeEnv";
    rapport["excludeEnv"] = true;
    if ("excludeNetwork" in rapport) rapport["excludeNetwork"] = true;
    rapport["directory"] = tmpdir();
    rapport["filename"] = FICHIER_RAPPORT;
    rapport["reportOnFatalError"] = true;
    return "actif";
  } catch {
    return "inactif-indisponible";
  }
}

// ── Redis (toujours borné dans le temps, toujours avalé) ──────────────────────────────────

function avecDelai<T>(p: Promise<T>, ms = DELAI_REDIS_MS): Promise<T | null> {
  return new Promise((resolve) => {
    const minuteur = setTimeout(() => resolve(null), ms);
    minuteur.unref?.();
    p.then(
      (v) => {
        clearTimeout(minuteur);
        resolve(v);
      },
      () => {
        clearTimeout(minuteur);
        resolve(null);
      },
    );
  });
}

export async function lireDernieresMesures(
  redis: RedisTrace,
): Promise<{ mesure: Mesure | null; sigterm: boolean }> {
  const h = await avecDelai(redis.hgetall(CLE_TRACE));
  return { mesure: hashVersMesure(h), sigterm: h?.["arret"] === "SIGTERM" };
}

/** Diagnostic au démarrage : lit, tranche, enregistre, nettoie. Ne lève jamais. */
export async function diagnostiquerRedemarrage(
  redis: RedisTrace | null,
  maintenant: Date = new Date(),
): Promise<Redemarrage | null> {
  try {
    const sortie = lireSortie();
    const rapport = lireRapport();
    let derniere: Mesure | null = null;
    let sigtermRedis = false;
    if (redis) {
      const l = await lireDernieresMesures(redis);
      derniere = l.mesure;
      sigtermRedis = l.sigterm;
    }
    const sigterm = sigtermRedis || sortie?.signal === "SIGTERM";
    const { type, detail } = calculerVerdict({
      sortie,
      rapportTasPlein: rapport.tasPlein,
      rapportPresent: rapport.present,
      sigterm,
      derniereMesure: derniere,
    });
    const verdict = libelleVerdict(type, detail);
    const age = derniere
      ? Math.max(0, Math.round((maintenant.getTime() - Date.parse(derniere.t)) / 1000))
      : null;
    const entree: Redemarrage = {
      t: maintenant.toISOString(),
      type,
      verdict,
      detail,
      ageTraceS: age,
      mesure: derniere
        ? {
            rss: derniere.rss,
            heapUsed: derniere.heapUsed,
            heapLimit: derniere.heapLimit,
            cgCourant: derniere.cgCourant,
            cgMax: derniere.cgMax,
            files: derniere.files,
          }
        : null,
    };
    console.warn(`[worker] redémarrage précédent : ${verdict}`);
    supprimerFichiers();
    if (redis) {
      await avecDelai(
        (async () => {
          await redis.lpush(CLE_REDEMARRAGES, JSON.stringify(entree));
          await redis.ltrim(CLE_REDEMARRAGES, 0, MAX_REDEMARRAGES - 1);
          await redis.expire(CLE_REDEMARRAGES, EXPIRATION_REDEMARRAGES_S);
          await redis.del(CLE_TRACE);
        })(),
      );
    }
    return entree;
  } catch {
    return null;
  }
}

/** Lecture tolérante pour l'écran admin : null = « Aucune mesure disponible ». */
export async function lireTraceAffichage(
  redis: RedisTrace,
  maintenant: Date = new Date(),
): Promise<{ mesure: Mesure | null; ageS: number | null; redemarrages: Redemarrage[] } | null> {
  try {
    const [h, liste] = await Promise.all([
      avecDelai(redis.hgetall(CLE_TRACE)),
      avecDelai(redis.lrange(CLE_REDEMARRAGES, 0, 9)),
    ]);
    const mesure = hashVersMesure(h);
    const redemarrages: Redemarrage[] = [];
    for (const brut of liste ?? []) {
      try {
        const o = JSON.parse(brut) as Redemarrage;
        if (
          typeof o.t === "string" &&
          typeof o.type === "string" &&
          typeof o.verdict === "string"
        ) {
          redemarrages.push(o);
        }
      } catch {
        /* entrée illisible : ignorée */
      }
    }
    if (!mesure && redemarrages.length === 0) return null;
    return {
      mesure,
      ageS: mesure
        ? Math.max(0, Math.round((maintenant.getTime() - Date.parse(mesure.t)) / 1000))
        : null,
      redemarrages: redemarrages.slice(0, 10),
    };
  } catch {
    return null;
  }
}

// ── Démarrage ─────────────────────────────────────────────────────────────────────────────

/** Sous-ensemble d'un Worker BullMQ : on n'écoute que ses événements, sans rien changer. */
interface WorkerObservable {
  name?: string;
  on?: (evt: string, fn: (...a: unknown[]) => void) => unknown;
}

export interface PoigneeTrace {
  /** Suit les files ayant un job en cours (compteurs par nom de file ; aucune donnée de job). */
  observerWorkers(workers: readonly unknown[]): void;
  /** À appeler au début du `shutdown` existant : note le signal reçu. Synchrone, sans effet de bord sur le drain. */
  signalerArret(signal: string): void;
  arreter(): void;
}

const POIGNEE_INERTE: PoigneeTrace = {
  observerWorkers() {},
  signalerArret() {},
  arreter() {},
};

export function demarrerTraceMemoire(
  opts: {
    redis?: RedisTrace | null;
    forcer?: boolean;
    intervalleMs?: number;
  } = {},
): PoigneeTrace {
  try {
    if (!opts.forcer && !traceActive()) return POIGNEE_INERTE;

    let redis: RedisTrace | null = opts.redis ?? null;

    const etat = { erreur: null as string | null, signal: null as string | null };
    const actifs = new Map<string, number>();
    let arrete = false;
    let minuteur: NodeJS.Timeout | null = null;
    let ecritureEnCours = false;

    const ecrireSortie = (code: number | null) =>
      ecrireSortieSync({
        code,
        erreur: etat.erreur,
        signal: etat.signal,
        heure: new Date().toISOString(),
      });

    // Rapport fatal (tas plein) : seulement si `excludeEnv` existe, voir configurerRapport.
    const rapport = configurerRapport();
    if (rapport !== "actif") {
      console.warn(`[worker] rapport de diagnostic Node non activé (${rapport}).`);
    }

    // Le diagnostic lit les fichiers AVANT que ce processus n'en écrive : exécuté d'abord, sans
    // bloquer le démarrage (Redis borné à 2 s). La mesure périodique ne démarre qu'après.
    void (async () => {
      if (opts.redis === undefined) {
        try {
          // Connexion unique et paresseuse (lazyConnect), déjà utilisée par le worker.
          redis = (await import("@/lib/redis")).redis as unknown as RedisTrace;
        } catch {
          redis = null;
        }
      }
      await diagnostiquerRedemarrage(redis);
      if (arrete) return;
      const tick = () => {
        if (ecritureEnCours || !redis) return;
        ecritureEnCours = true;
        const r = redis;
        const files = [...actifs.entries()]
          .filter(([, n]) => n > 0)
          .map(([nom]) => nom)
          .sort();
        void avecDelai(
          (async () => {
            await r.hset(CLE_TRACE, mesureVersHash(mesurer(files)));
            await r.expire(CLE_TRACE, EXPIRATION_TRACE_S);
          })(),
        ).finally(() => {
          ecritureEnCours = false;
        });
      };
      tick();
      minuteur = setInterval(tick, opts.intervalleMs ?? INTERVALLE_MESURE_MS);
      minuteur.unref();
    })().catch(() => undefined);

    const surExit = (code: number) => ecrireSortie(code);
    process.on("exit", surExit);
    // `uncaughtExceptionMonitor` observe sans changer le comportement (le processus plante comme avant).
    const surErreur = (err: unknown) => {
      etat.erreur = assainirNomErreur((err as { name?: unknown } | null)?.name);
      ecrireSortie(null);
    };
    process.on("uncaughtExceptionMonitor", surErreur);

    return {
      observerWorkers(workers) {
        try {
          for (const brut of workers) {
            const w = brut as WorkerObservable | null;
            if (typeof w?.on !== "function" || typeof w.name !== "string") continue;
            const nom = w.name;
            w.on("active", () => actifs.set(nom, (actifs.get(nom) ?? 0) + 1));
            const fin = () => actifs.set(nom, Math.max(0, (actifs.get(nom) ?? 0) - 1));
            w.on("completed", fin);
            w.on("failed", fin);
          }
        } catch {
          /* observation facultative */
        }
      },
      signalerArret(signal) {
        try {
          etat.signal = /^SIG[A-Z0-9]{1,10}$/.test(signal) ? signal : null;
          ecrireSortie(null);
          if (redis && etat.signal === "SIGTERM") {
            // Au cas où le conteneur est recréé (fichiers perdus) : marqueur dans Redis, sans attendre.
            void avecDelai(redis.hset(CLE_TRACE, { arret: "SIGTERM" }));
          }
        } catch {
          /* avalé */
        }
      },
      arreter() {
        arrete = true;
        if (minuteur) clearInterval(minuteur);
        process.off("exit", surExit);
        process.off("uncaughtExceptionMonitor", surErreur);
      },
    };
  } catch {
    return POIGNEE_INERTE;
  }
}
