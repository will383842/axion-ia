/**
 * Ce que le site ET le worker voient vraiment de chaque interrupteur SEO.
 *
 * Coolify ne rend pas les valeurs, et le site ne voit pas l'environnement du worker : à son démarrage,
 * le worker écrit donc dans Redis (`seo:interrupteurs:worker`) allumé / éteint pour la liste fermée du
 * registre, la date et son SHA. Jamais une valeur. La console lit ce relevé et y joint ce que le site voit.
 *
 * Un relevé absent, illisible ou d'une autre version vaut « inconnu », JAMAIS « éteint ».
 */
import { pilotageSeoActif } from "../interrupteur";
import { estLuPar, interrupteurAllume, INTERRUPTEURS_SEO } from "./registre";

export const CLE_RELEVE_INTERRUPTEURS = "seo:interrupteurs:worker";

type Env = Readonly<Record<string, string | undefined>>;

/** Premier SHA de commit reconnu ; « HEAD », « dev » ou vide ne sont pas des versions. */
function premierSha(...candidats: ReadonlyArray<string | undefined>): string | null {
  for (const c of candidats) {
    const sha = c?.trim().toLowerCase();
    if (sha && /^[0-9a-f]{7,40}$/.test(sha)) return sha;
  }
  return null;
}

/** Un des deux SHA peut être abrégé (7 caractères au moins). */
const memeVersion = (a: string | null, b: string | null): boolean =>
  a !== null && b !== null && (a.startsWith(b) || b.startsWith(a));

export interface DepsPublication {
  readonly env?: Env;
  readonly redis?: () => Promise<{
    get: (cle: string) => Promise<string | null>;
    set: (cle: string, valeur: string) => Promise<unknown>;
    del: (cle: string) => Promise<unknown>;
  }>;
  readonly maintenant?: Date;
  /** Attente avant chaque nouvel essai (ms) ; vide = un seul essai. */
  readonly attentesMs?: ReadonlyArray<number>;
  /** Au-delà, un Redis muet compte comme une panne. */
  readonly delaiMs?: number;
}

/**
 * Sans nouvel essai, un Redis en panne au démarrage laisserait l'ANCIEN relevé passer pour l'état réel
 * (même version). Peu d'essais, sur deux minutes environ. Un ancien worker qui écrit encore ne remplace
 * jamais un relevé plus récent que son propre démarrage.
 */
const ATTENTES_MS: ReadonlyArray<number> = [5_000, 20_000, 60_000];

/** Date d'écriture d'un relevé en place ; absente, illisible ou dans le futur (horloge fausse) : `null`. */
function dateReleve(brut: string | null): number | null {
  try {
    const t = Date.parse(String((JSON.parse(brut ?? "null") as { ecritLe?: unknown })?.ecritLe));
    return Number.isFinite(t) && t <= Date.now() ? t : null;
  } catch {
    return null;
  }
}

async function borner<T>(travail: Promise<T>, delaiMs: number): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      travail,
      new Promise<never>((_, refuser) => {
        minuterie = setTimeout(() => refuser(new Error("délai")), delaiMs);
      }),
    ]);
  } finally {
    clearTimeout(minuterie);
  }
}

/** `unref` : une attente en cours ne retient jamais l'arrêt du worker. */
const attendre = (ms: number) =>
  new Promise<void>((ok) => {
    setTimeout(ok, ms).unref();
  });

/**
 * Appelée au démarrage du worker, sans être attendue. Ne lève jamais : une panne Redis ne gêne rien, et
 * l'écriture est retentée quelques fois en arrière-plan.
 * Suivi éteint : rien n'est écrit, et l'ancien relevé est retiré (il annoncerait un état périmé).
 */
export async function publierReleveInterrupteurs(deps: DepsPublication = {}): Promise<void> {
  const env = deps.env ?? process.env;
  const demarrage = deps.maintenant ?? new Date();
  const releve = JSON.stringify({
    ecritLe: demarrage.toISOString(),
    // Image GHCR : son propre commit. Bâti depuis les sources : `SOURCE_COMMIT` de Coolify.
    sha: premierSha(env["AXION_IMAGE_SHA"], env["SOURCE_COMMIT"], env["SENTRY_RELEASE"]),
    etats: Object.fromEntries(
      INTERRUPTEURS_SEO.map(({ nom }) => [nom, interrupteurAllume(nom, env)]),
    ),
  });
  const ecrire = async () => {
    const redis = await (
      deps.redis ?? (async () => (await import("../adaptateur/axion-lib-redis")).redis)
    )();
    const enPlace = dateReleve(await redis.get(CLE_RELEVE_INTERRUPTEURS));
    if (enPlace !== null && enPlace > demarrage.getTime()) return;
    if (pilotageSeoActif(env)) await redis.set(CLE_RELEVE_INTERRUPTEURS, releve);
    else await redis.del(CLE_RELEVE_INTERRUPTEURS);
  };
  for (const attente of [0, ...(deps.attentesMs ?? ATTENTES_MS)]) {
    if (attente > 0) await attendre(attente);
    try {
      await borner(ecrire(), deps.delaiMs ?? 10_000);
      return;
    } catch {
      console.warn("[seo-interrupteurs] relevé non écrit (Redis indisponible)");
    }
  }
}

export type EtatInterrupteur = "allume" | "eteint" | "inconnu" | "sans-objet";

export interface LigneInterrupteur {
  readonly nom: string;
  readonly libelle: string;
  readonly site: EtatInterrupteur;
  readonly worker: EtatInterrupteur;
}

export type ReleveWorker =
  | { readonly connu: true; readonly ecritLe: string; readonly shaWorker: string }
  | { readonly connu: false; readonly raison: "absent" | "illisible" }
  | {
      readonly connu: false;
      readonly raison: "autre-version";
      readonly ecritLe: string;
      readonly shaWorker: string | null;
      readonly shaSite: string | null;
    };

export interface VueInterrupteurs {
  readonly lignes: ReadonlyArray<LigneInterrupteur>;
  readonly worker: ReleveWorker;
}

const estObjet = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function lireReleve(
  brut: string | null,
  shaSite: string | null,
): { releve: ReleveWorker; etats: Record<string, unknown> } {
  const inconnu = (raison: "absent" | "illisible") => ({
    releve: { connu: false, raison } as const,
    etats: {},
  });
  if (brut === null) return inconnu("absent");
  let o: unknown;
  try {
    o = JSON.parse(brut);
  } catch {
    return inconnu("illisible");
  }
  if (!estObjet(o) || !estObjet(o["etats"])) return inconnu("illisible");
  const ecritLe = o["ecritLe"];
  if (typeof ecritLe !== "string" || !Number.isFinite(Date.parse(ecritLe))) {
    return inconnu("illisible");
  }
  const shaWorker = typeof o["sha"] === "string" ? premierSha(o["sha"]) : null;
  if (shaWorker === null || !memeVersion(shaWorker, shaSite)) {
    return {
      releve: { connu: false, raison: "autre-version", ecritLe, shaWorker, shaSite },
      etats: {},
    };
  }
  return { releve: { connu: true, ecritLe, shaWorker }, etats: o["etats"] };
}

export function vueInterrupteurs(envSite: Env, brut: string | null): VueInterrupteurs {
  // L'image du site ne porte son SHA à l'exécution que dans `SENTRY_RELEASE` (Dockerfile).
  const shaSite = premierSha(envSite["SENTRY_RELEASE"], envSite["BUILD_SHA"]);
  const { releve, etats } = lireReleve(brut, shaSite);
  const etat = (v: unknown): EtatInterrupteur =>
    v === true ? "allume" : v === false ? "eteint" : "inconnu";
  return {
    worker: releve,
    lignes: INTERRUPTEURS_SEO.map((i) => ({
      nom: i.nom,
      libelle: i.libelle,
      site: estLuPar(i, "site") ? etat(interrupteurAllume(i.nom, envSite)) : "sans-objet",
      worker: estLuPar(i, "worker") ? etat(etats[i.nom]) : "sans-objet",
    })),
  };
}

export interface DepsLecture {
  readonly env?: Env;
  readonly redis?: () => Promise<{ get: (cle: string) => Promise<string | null> }>;
  readonly delaiMs?: number;
}

/** Lecture seule, bornée : un Redis en panne ou muet rend « illisible » sans retenir la page. */
export async function chargerInterrupteurs(deps: DepsLecture = {}): Promise<VueInterrupteurs> {
  const env = deps.env ?? process.env;
  try {
    const redis = await (
      deps.redis ?? (async () => (await import("../adaptateur/axion-lib-redis")).redis)
    )();
    const brut = await borner(redis.get(CLE_RELEVE_INTERRUPTEURS), deps.delaiMs ?? 2_000);
    return vueInterrupteurs(env, brut);
  } catch {
    return vueInterrupteurs(env, "");
  }
}
