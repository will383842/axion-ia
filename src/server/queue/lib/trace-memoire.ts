// Trace de redémarrage du conteneur worker (limite mémoire 1 Go).
//
// Objectif : savoir POURQUOI le worker redémarre, sans accès aux journaux du conteneur.
// - toutes les 10 s : une mesure (mémoire, files actives) dans le hash Redis
//   `worker:trace:<nom d'hôte du conteneur>` : une clé PAR conteneur, car pendant une mise en ligne
//   l'ancien conteneur écrit encore (jusqu'à 10 min) pendant que le nouveau démarre ;
// - `worker:trace:courant` désigne le conteneur le plus récent (posé au démarrage, jamais par
//   l'ancien) : l'écran le lit sans parcourir les clés ;
// - à l'arrêt : un petit fichier écrit de façon SYNCHRONE dans os.tmpdir() ;
// - au démarrage suivant : un verdict tiré de la trace de SON hôte, rangé dans la liste Redis
//   `worker:redemarrages` (20 au plus) et dans une ligne de journal. Pas de trace pour cet hôte =
//   nouveau conteneur (mise en ligne), aucune conclusion de mort.
//
// Règles de sûreté (verrouillées par `__tests__/trace-memoire.spec.ts`) :
// - on n'écrit JAMAIS de variable d'environnement, de message d'erreur ni de pile : seulement un verdict, un NOM d'erreur assaini et des nombres ;
// - aucune panne (Redis, disque, fichier illisible) ne remonte : la trace ne bloque ni le
//   démarrage, ni l'arrêt, ni le drain ;
// - aucun gestionnaire `uncaughtException` / `unhandledRejection` (le comportement du worker ne
//   change pas) : seulement `uncaughtExceptionMonitor`, qui observe sans rien modifier ;
// - arrêt par `WORKER_TRACE_DISABLED=true`, et éteinte aussi en test.

import { readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { hostname, tmpdir } from "node:os";
import { join } from "node:path";
import v8 from "node:v8";

/** Préfixe : la clé d'un conteneur est `worker:trace:<hôte>`. */
export const CLE_TRACE = "worker:trace";
/** Nom d'hôte du conteneur le plus récent (posé au démarrage uniquement). */
export const CLE_COURANT = "worker:trace:courant";
export const CLE_REDEMARRAGES = "worker:redemarrages";
export const INTERVALLE_MESURE_MS = 10_000;
export const EXPIRATION_TRACE_S = 7 * 24 * 3600;
export const EXPIRATION_REDEMARRAGES_S = 30 * 24 * 3600;
export const MAX_REDEMARRAGES = 20;
/** Au-delà de ce ratio (mémoire/limite) on parle de « proche de la limite ». */
export const SEUIL_PROCHE_LIMITE = 0.9;

const FICHIER_SORTIE = "axion-worker-sortie.json";
const DELAI_REDIS_MS = 2_000;

export type TypeVerdict =
  | "tas-plein"
  | "sortie-code"
  | "erreur-non-geree"
  | "tue-memoire-haute"
  | "tue-memoire-basse"
  | "sigterm"
  | "sigint"
  | "oom-prouve"
  | "nouveau-conteneur"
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
  /** true : `inactive_file` illisible, `cgCourant` est la valeur brute de memory.current. */
  cgBrut: boolean;
  /** Compteur oom_kill du cgroup (memory.events), null si le noyau ne l'expose pas. */
  oomKill: number | null;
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
  mesure: Pick<
    Mesure,
    "rss" | "heapUsed" | "heapLimit" | "cgCourant" | "cgMax" | "cgBrut" | "oomKill" | "files"
  > | null;
}

/** Sous-ensemble d'ioredis utilisé ici (facilite les doublures en test). */
export interface RedisTrace {
  /** Statut ioredis : seul « ready » autorise une écriture (sinon elle s'empilerait hors ligne). */
  status?: string;
  get(cle: string): Promise<string | null>;
  set(cle: string, valeur: string, mode: "EX", secondes: number): Promise<unknown>;
  hset(cle: string, valeurs: Record<string, string>): Promise<unknown>;
  hgetall(cle: string): Promise<Record<string, string> | null>;
  expire(cle: string, secondes: number): Promise<unknown>;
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

export interface CgroupLu {
  courant: number | null;
  max: number | null;
  brut: boolean;
  oomKill: number | null;
}

function valeurDeLigne(texte: string | null, cle: string): number | null {
  if (!texte) return null;
  for (const ligne of texte.split("\n")) {
    const [k, v] = ligne.trim().split(/\s+/);
    if (k === cle) return nombre(v);
  }
  return null;
}

function lireFichierTexte(c: string): string | null {
  try {
    return readFileSync(c, "utf8");
  } catch {
    return null;
  }
}

/** Mémoire du conteneur : memory.current moins inactive_file (cache récupérable). */
export function lireCgroup(lire: (chemin: string) => string | null = lireFichierTexte): CgroupLu {
  const brutCourant = nombre(lire("/sys/fs/cgroup/memory.current")?.trim());
  const max = nombre(lire("/sys/fs/cgroup/memory.max")?.trim()); // « max » → null
  const inactif = valeurDeLigne(lire("/sys/fs/cgroup/memory.stat"), "inactive_file");
  const oomKill = valeurDeLigne(lire("/sys/fs/cgroup/memory.events"), "oom_kill");
  if (brutCourant === null) return { courant: null, max, brut: false, oomKill };
  if (inactif === null) return { courant: brutCourant, max, brut: true, oomKill };
  return { courant: Math.max(0, brutCourant - inactif), max, brut: false, oomKill };
}

export function mesurer(files: string[] = [], cgroup: () => CgroupLu = () => lireCgroup()): Mesure {
  const m = process.memoryUsage();
  const cg = cgroup();
  return {
    t: new Date().toISOString(),
    rss: m.rss,
    heapUsed: m.heapUsed,
    heapTotal: m.heapTotal,
    external: m.external,
    heapLimit: v8.getHeapStatistics().heap_size_limit,
    cgCourant: cg.courant,
    cgMax: cg.max,
    cgBrut: cg.brut,
    oomKill: cg.oomKill,
    files,
  };
}

/** `arret` : signal en cours (« SIGTERM »…) ou chaîne vide ; réécrit à CHAQUE mesure. */
export function mesureVersHash(m: Mesure, arret = ""): Record<string, string> {
  return {
    t: m.t,
    rss: String(m.rss),
    heapUsed: String(m.heapUsed),
    heapTotal: String(m.heapTotal),
    external: String(m.external),
    heapLimit: String(m.heapLimit),
    cgCourant: m.cgCourant === null ? "" : String(m.cgCourant),
    cgMax: m.cgMax === null ? "" : String(m.cgMax),
    cgBrut: m.cgBrut ? "1" : "",
    oomKill: m.oomKill === null ? "" : String(m.oomKill),
    arret,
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
    cgBrut: h["cgBrut"] === "1",
    oomKill: nombre(h["oomKill"]),
    files: (h["files"] ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => /^[A-Za-z0-9:_.-]{1,80}$/.test(s)),
  };
}

export interface EntreeVerdict {
  sortie: SortieFichier | null;
  /** Signal d'arrêt journalisé (fichier ou marqueur Redis de CE conteneur). */
  signal: "SIGTERM" | "SIGINT" | null;
  /** oom_kill en hausse depuis la dernière mesure : arrêt par manque de mémoire PROUVÉ. */
  oomProuve: boolean;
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
    case "sigint":
      return "arrêt demandé (SIGINT)";
    case "oom-prouve":
      return "arrêt par manque de mémoire (prouvé)";
    case "nouveau-conteneur":
      return "nouveau conteneur (mise en ligne)";
    case "premier-demarrage":
      return "premier démarrage";
  }
}

function memoireProcheDeLaLimite(m: Mesure): boolean {
  if (m.cgCourant !== null && m.cgMax !== null && m.cgMax > 0) {
    return m.cgCourant / m.cgMax >= SEUIL_PROCHE_LIMITE;
  }
  // Sans cgroup lisible : 1 Go (limite du conteneur) pour le RSS.
  return m.rss / 1_073_741_824 >= SEUIL_PROCHE_LIMITE;
}

export function calculerVerdict(e: EntreeVerdict): { type: TypeVerdict; detail: string | null } {
  if (e.oomProuve) return { type: "oom-prouve", detail: null };
  if (e.signal === "SIGTERM") return { type: "sigterm", detail: null };
  if (e.signal === "SIGINT") return { type: "sigint", detail: null };
  if (e.sortie?.erreur) return { type: "erreur-non-geree", detail: e.sortie.erreur };
  if (e.sortie && e.sortie.code !== null) {
    return { type: "sortie-code", detail: String(e.sortie.code) };
  }
  const m = e.derniereMesure;
  // Pas de trace pour cet hôte : conteneur recréé par la mise en ligne, aucune conclusion de mort.
  if (!m) return { type: "nouveau-conteneur", detail: null };
  // Trace présente sans marqueur d'arrêt : disparition brutale (SIGKILL, OOM-killer du conteneur).
  // Le tas plein ne se lit que sur la DERNIÈRE mesure (heapUsed / heapLimit).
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

function supprimerFichiers(): void {
  try {
    unlinkSync(chemin(FICHIER_SORTIE));
  } catch {
    /* absent ou illisible */
  }
}

/** Nom d'hôte du conteneur (stable à un redémarrage, différent quand le conteneur est recréé). */
export function nomHote(): string {
  try {
    return (
      hostname()
        .replace(/[^A-Za-z0-9._-]/g, "_")
        .slice(0, 64) || "inconnu"
    );
  } catch {
    return "inconnu";
  }
}

export const cleDeLHote = (hote: string) => `${CLE_TRACE}:${hote}`;

const redisPret = (r: RedisTrace | null): r is RedisTrace => !!r && r.status === "ready";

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

export interface OptionsDiagnostic {
  maintenant?: Date;
  hote?: string;
  cgroup?: () => CgroupLu;
}

/** Diagnostic au démarrage : lit, tranche, enregistre. Ne lève jamais. */
export async function diagnostiquerRedemarrage(
  redis: RedisTrace | null,
  opts: OptionsDiagnostic = {},
): Promise<Redemarrage | null> {
  try {
    const maintenant = opts.maintenant ?? new Date();
    const hote = opts.hote ?? nomHote();
    const sortie = lireSortie();
    const h = redis ? await avecDelai(redis.hgetall(cleDeLHote(hote))) : null;
    const derniere = hashVersMesure(h);
    const arret = h?.["arret"];
    const signal: "SIGTERM" | "SIGINT" | null =
      arret === "SIGTERM" || arret === "SIGINT"
        ? arret
        : sortie?.signal === "SIGTERM" || sortie?.signal === "SIGINT"
          ? sortie.signal
          : null;
    const avant = derniere?.oomKill ?? null;
    const apres = (opts.cgroup ?? (() => lireCgroup()))().oomKill;
    const oomProuve = avant !== null && apres !== null && apres > avant;
    const { type, detail } = calculerVerdict({
      sortie,
      signal,
      oomProuve,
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
            cgBrut: derniere.cgBrut,
            oomKill: derniere.oomKill,
            files: derniere.files,
          }
        : null,
    };
    console.warn(`[worker] redémarrage précédent : ${verdict}`);
    supprimerFichiers();
    if (redisPret(redis)) {
      await avecDelai(
        (async () => {
          await redis.lpush(CLE_REDEMARRAGES, JSON.stringify(entree));
          await redis.ltrim(CLE_REDEMARRAGES, 0, MAX_REDEMARRAGES - 1);
          await redis.expire(CLE_REDEMARRAGES, EXPIRATION_REDEMARRAGES_S);
          // Posé par le nouveau conteneur seulement : l'ancien n'écrit que sa propre clé.
          await redis.set(CLE_COURANT, hote, "EX", EXPIRATION_TRACE_S);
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
    const [hote, liste] = await Promise.all([
      avecDelai(redis.get(CLE_COURANT)),
      avecDelai(redis.lrange(CLE_REDEMARRAGES, 0, 9)),
    ]);
    const h =
      hote && /^[A-Za-z0-9._-]{1,64}$/.test(hote)
        ? await avecDelai(redis.hgetall(cleDeLHote(hote)))
        : null;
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
    hote?: string;
    cgroup?: () => CgroupLu;
  } = {},
): PoigneeTrace {
  try {
    if (!opts.forcer && !traceActive()) return POIGNEE_INERTE;

    let redis: RedisTrace | null = opts.redis ?? null;
    const hote = opts.hote ?? nomHote();
    const cgroup = opts.cgroup ?? (() => lireCgroup());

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
      await diagnostiquerRedemarrage(redis, { hote, cgroup });
      if (arrete) return;
      const tick = () => {
        // Redis pas prêt : on saute la mesure plutôt que de l'empiler dans la file hors ligne.
        if (ecritureEnCours || !redisPret(redis)) return;
        ecritureEnCours = true;
        const r = redis;
        const files = [...actifs.entries()]
          .filter(([, n]) => n > 0)
          .map(([nom]) => nom)
          .sort();
        void avecDelai(
          (async () => {
            await r.hset(
              cleDeLHote(hote),
              mesureVersHash(mesurer(files, cgroup), etat.signal ?? ""),
            );
            await r.expire(cleDeLHote(hote), EXPIRATION_TRACE_S);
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
          if (redisPret(redis) && etat.signal) {
            // Au cas où le conteneur est recréé (fichiers perdus) : marqueur dans la clé de CE
            // conteneur, sans attendre ; la mesure suivante le réécrit avec le signal en cours.
            void avecDelai(redis.hset(cleDeLHote(hote), { arret: etat.signal }));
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
