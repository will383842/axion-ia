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
import { interrupteurAllume, INTERRUPTEURS_SEO } from "./registre";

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
    set: (cle: string, valeur: string) => Promise<unknown>;
    del: (cle: string) => Promise<unknown>;
  }>;
  readonly maintenant?: Date;
}

/**
 * Appelée au démarrage du worker, sans être attendue. Ne lève jamais : une panne Redis ne gêne rien.
 * Suivi éteint : rien n'est écrit, et l'ancien relevé est retiré (il annoncerait un état périmé).
 */
export async function publierReleveInterrupteurs(deps: DepsPublication = {}): Promise<void> {
  const env = deps.env ?? process.env;
  try {
    const redis = await (
      deps.redis ?? (async () => (await import("../adaptateur/axion-lib-redis")).redis)
    )();
    if (!pilotageSeoActif(env)) {
      await redis.del(CLE_RELEVE_INTERRUPTEURS);
      return;
    }
    const releve = {
      ecritLe: (deps.maintenant ?? new Date()).toISOString(),
      // Le worker n'a pas d'image GHCR : Coolify lui injecte `SOURCE_COMMIT`.
      sha: premierSha(env["SOURCE_COMMIT"], env["SENTRY_RELEASE"]),
      etats: Object.fromEntries(
        INTERRUPTEURS_SEO.map(({ nom }) => [nom, interrupteurAllume(nom, env)]),
      ),
    };
    await redis.set(CLE_RELEVE_INTERRUPTEURS, JSON.stringify(releve));
  } catch {
    console.warn("[seo-interrupteurs] relevé non écrit (Redis indisponible)");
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
    lignes: INTERRUPTEURS_SEO.map(({ nom, cible, libelle }) => ({
      nom,
      libelle,
      site: cible === "worker" ? "sans-objet" : etat(interrupteurAllume(nom, envSite)),
      worker: cible === "site" ? "sans-objet" : etat(etats[nom]),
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
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    const redis = await (
      deps.redis ?? (async () => (await import("../adaptateur/axion-lib-redis")).redis)
    )();
    const brut = await Promise.race([
      redis.get(CLE_RELEVE_INTERRUPTEURS),
      new Promise<never>((_, refuser) => {
        minuterie = setTimeout(() => refuser(new Error("délai")), deps.delaiMs ?? 2_000);
      }),
    ]);
    return vueInterrupteurs(env, brut);
  } catch {
    return vueInterrupteurs(env, "");
  } finally {
    clearTimeout(minuterie);
  }
}
