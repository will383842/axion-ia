/**
 * Pose de la pagination par curseur (IMP-07) sur les listes de la console apporteurs — IMP-20.
 *
 * - le secret du curseur vient de `AUTH_SECRET` (jamais écrit en dur en production) ;
 * - un curseur illisible ou trafiqué ne casse pas la page : on repart de la première page et la
 *   page le DIT (`curseurRefuse`), jamais de page vide muette ;
 * - un tri DÉCROISSANT sur une date se fait avec la clé `-date.getTime()` (le module IMP-07 ne
 *   compare que dans l'ordre croissant de `(clé, id)`) : `cleDecroissante`.
 */
import {
  CurseurInvalideError,
  LIMITE_MAX_PAGE,
  preparerPage,
  type PositionCurseur,
  type RequetePage,
} from "./liste-curseur";

/** Taille d'une page de la console : au plus la limite du module (100). */
export const LIGNES_PAR_PAGE_CONSOLE = LIMITE_MAX_PAGE;

export function secretCurseurConsole(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret) return secret;
  // Hors production seulement (tests, build de stub) : jamais de repli en production.
  if (process.env.NODE_ENV === "production") {
    throw new CurseurInvalideError("Secret de curseur absent");
  }
  return "curseur-console-hors-production";
}

export interface PageDemandee {
  requete: RequetePage;
  /** Le curseur reçu était illisible : la page repart du début et l'écran le dit. */
  curseurRefuse: boolean;
}

export function demanderPageConsole(curseur: string | undefined, limite?: number): PageDemandee {
  const secret = secretCurseurConsole();
  try {
    return {
      requete: preparerPage(
        { limite: limite ?? LIGNES_PAR_PAGE_CONSOLE, curseur: curseur ?? null },
        secret,
      ),
      curseurRefuse: false,
    };
  } catch (err) {
    if (!(err instanceof CurseurInvalideError)) throw err;
    return {
      requete: preparerPage({ limite: limite ?? LIGNES_PAR_PAGE_CONSOLE }, secret),
      curseurRefuse: true,
    };
  }
}

/** Position d'une ligne triée par date DÉCROISSANTE puis id croissant. */
export function cleDecroissante(date: Date, id: string): PositionCurseur {
  return { cle: -date.getTime(), id };
}

/**
 * Clause Prisma « strictement après le curseur » pour un tri `date desc, id asc`
 * (valable pour `cleDecroissante`). `null` sur la première page.
 */
export function apresDateDecroissante(
  champ: string,
  apres: PositionCurseur | null,
  champId = "id",
): Array<Record<string, unknown>> | null {
  if (!apres) return null;
  if (typeof apres.cle !== "number") throw new CurseurInvalideError();
  const date = new Date(-apres.cle);
  return [{ [champ]: { lt: date } }, { [champ]: date, [champId]: { gt: apres.id } }];
}

/** Clause Prisma « strictement après le curseur » pour un tri `date asc, id asc`. */
export function apresDateCroissante(
  champ: string,
  apres: PositionCurseur | null,
  champId = "id",
): Array<Record<string, unknown>> | null {
  if (!apres) return null;
  if (typeof apres.cle !== "number") throw new CurseurInvalideError();
  const date = new Date(apres.cle);
  return [{ [champ]: { gt: date } }, { [champ]: date, [champId]: { gt: apres.id } }];
}
