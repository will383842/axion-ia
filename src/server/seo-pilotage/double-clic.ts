/**
 * Double clic : le second envoi rend le résultat du premier, et seulement le sien (relecture 545).
 *
 * Au premier succès, une clé Redis d'une minute est posée pour « geste + élément + personne ». Sans elle
 * (autre personne, autre geste, plus d'une minute, Redis en panne), le second envoi reçoit le refus normal.
 * Rien d'autre n'en dépend : le geste est protégé en base, la clé ne choisit que le message.
 *
 * Aucune donnée personnelle en clair : la personne est son identifiant interne, et l'élément (une adresse
 * de page peut porter un nom) est haché. La clé expire seule.
 */
import { createHash } from "node:crypto";

export const PREFIXE_CLE_DOUBLE_CLIC = "seo:double-clic:";
export const DOUBLE_CLIC_S = 60;
/** Redis injoignable : le client réessaie longtemps, l'écran n'attend pas. */
const DELAI_REDIS_MS = 500;
/** Envois simultanés : le second peut lire avant que le premier ait posé sa clé, juste après la base. */
const LECTURES = 4;
const PAUSE_LECTURE_MS = 100;

export interface RedisDoubleClic {
  set(cle: string, valeur: string, mode: "EX", secondes: number): Promise<unknown>;
  get(cle: string): Promise<string | null>;
}

export interface Geste {
  readonly geste:
    | "maj-valider"
    | "maj-refuser"
    | "correction-traitee"
    | "correction-ecartee"
    | "remettre-au-plan"
    | "essai-arreter";
  readonly element: string;
  /** Identifiant interne de la personne, jamais son adresse e-mail. */
  readonly personne: string;
}

export function cleDoubleClic(g: Geste): string {
  const element = createHash("sha256").update(g.element).digest("hex").slice(0, 32);
  return `${PREFIXE_CLE_DOUBLE_CLIC}${g.geste}:${element}:${g.personne}`;
}

async function borner<T>(appel: Promise<T>): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      appel,
      new Promise<never>((_ok, rejeter) => {
        minuterie = setTimeout(() => rejeter(new Error("redis muet")), DELAI_REDIS_MS);
      }),
    ]);
  } finally {
    clearTimeout(minuterie);
  }
}

/** À appeler dès que le geste a réussi. Ne lève jamais : le geste est fait, Redis n'y change rien. */
export async function noterPremierSucces(redis: RedisDoubleClic, g: Geste): Promise<void> {
  try {
    await borner(redis.set(cleDoubleClic(g), "1", "EX", DOUBLE_CLIC_S));
  } catch {
    /* le second envoi recevra le refus normal */
  }
}

/** Cette personne vient-elle de réussir ce geste sur cet élément ? Dans le doute, non. */
export async function estSecondEnvoi(redis: RedisDoubleClic, g: Geste): Promise<boolean> {
  const cle = cleDoubleClic(g);
  try {
    for (let i = 0; i < LECTURES; i++) {
      if (i > 0) await new Promise((r) => setTimeout(r, PAUSE_LECTURE_MS));
      if ((await borner(redis.get(cle))) !== null) return true;
    }
  } catch {
    /* Redis en panne : refus normal */
  }
  return false;
}
