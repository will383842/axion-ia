/**
 * Pagination par curseur opaque sur `(clé de tri, id)` — IMP-07.
 *
 * Contrat :
 * - ordre stable : tri croissant sur `(cle, id)`, l'id départage les ex-aequo ;
 * - au plus 100 lignes par page ; une limite supérieure est REFUSÉE, jamais
 *   rabotée en silence ;
 * - aucun plafond silencieux : la page dit elle-même s'il y a une suite
 *   (`suite`) et rend le curseur pour la lire ;
 * - curseur signé (HMAC-SHA256) : un curseur modifié ou signé avec un autre
 *   secret est refusé (`CurseurInvalideError`).
 *
 * Module sans accès base : il prépare la requête (`apres`, `take`) et
 * construit la page. Aucun écran ne l'utilise encore (lots IMP-20).
 *
 * ⚠️ Ordre de la source (relecture IMP-07) : `comparerPositions` compare les
 * chaînes en unités UTF-16, comme `COLLATE "C"` pour des ids cuid/uuid ASCII.
 * Une clé texte triée dans une collation linguistique (fr_FR, ICU) ne suit pas
 * cet ordre : l'appelant trie ET filtre en `COLLATE "C"`, ou choisit une clé
 * numérique. Une clé ne vaut jamais `null` (COALESCE côté requête) ; une date
 * passe en nombre (`getTime()`, à la milliseconde, tronquée pareil côté SQL).
 * La charge est signée, pas chiffrée : la clé est lisible par le porteur.
 */
import { createHmac, timingSafeEqual } from "node:crypto";

export const LIMITE_MAX_PAGE = 100;
export const LIMITE_PAR_DEFAUT = 50;

export type CleTri = string | number;

export interface PositionCurseur {
  cle: CleTri;
  id: string;
}

export class CurseurInvalideError extends Error {
  constructor(message = "Curseur invalide") {
    super(message);
    this.name = "CurseurInvalideError";
  }
}

export class LimiteInvalideError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LimiteInvalideError";
  }
}

function signer(charge: string, secret: string): string {
  return createHmac("sha256", secret).update(charge).digest("base64url");
}

function exigerSecret(secret: string): void {
  if (!secret) throw new CurseurInvalideError("Secret de curseur absent");
}

/** Longueur maximale d'un curseur reçu, vérifiée avant tout calcul. */
export const LONGUEUR_MAX_CURSEUR = 2048;

/** Clé acceptée : chaîne, ou nombre fini dont la valeur entière est exacte. */
function cleValide(cle: unknown): cle is CleTri {
  if (typeof cle === "string") return true;
  if (typeof cle !== "number" || !Number.isFinite(cle)) return false;
  return !Number.isInteger(cle) || Number.isSafeInteger(cle);
}

export function encoderCurseur(position: PositionCurseur, secret: string): string {
  exigerSecret(secret);
  // Refuser ICI ce que le décodage refuserait : sinon la page rendrait un
  // curseur illisible, et la suite serait perdue (clé null, NaN, Date, entier
  // au-delà de 2^53).
  if (!cleValide(position.cle) || typeof position.id !== "string") {
    throw new CurseurInvalideError("Position de curseur non encodable");
  }
  const charge = Buffer.from(JSON.stringify([position.cle, position.id])).toString("base64url");
  return `${charge}.${signer(charge, secret)}`;
}

export function decoderCurseur(curseur: string, secret: string): PositionCurseur {
  exigerSecret(secret);
  const parties =
    typeof curseur === "string" && curseur.length <= LONGUEUR_MAX_CURSEUR ? curseur.split(".") : [];
  if (parties.length !== 2) throw new CurseurInvalideError();
  const [charge, signature] = parties as [string, string];
  const attendue = Buffer.from(signer(charge, secret));
  const recue = Buffer.from(signature);
  if (attendue.length !== recue.length || !timingSafeEqual(attendue, recue)) {
    throw new CurseurInvalideError();
  }
  let valeur: unknown;
  try {
    valeur = JSON.parse(Buffer.from(charge, "base64url").toString("utf8"));
  } catch {
    throw new CurseurInvalideError();
  }
  if (
    !Array.isArray(valeur) ||
    valeur.length !== 2 ||
    !cleValide(valeur[0]) ||
    typeof valeur[1] !== "string"
  ) {
    throw new CurseurInvalideError();
  }
  return { cle: valeur[0] as CleTri, id: valeur[1] };
}

/** Valide la limite demandée : entier de 1 à 100, sinon refus (pas de rabot). */
export function validerLimite(limite: number | undefined): number {
  if (limite === undefined) return LIMITE_PAR_DEFAUT;
  if (!Number.isInteger(limite) || limite < 1) {
    throw new LimiteInvalideError("La limite doit être un entier positif");
  }
  if (limite > LIMITE_MAX_PAGE) {
    throw new LimiteInvalideError(`La limite ne peut pas dépasser ${LIMITE_MAX_PAGE}`);
  }
  return limite;
}

export interface RequetePage {
  /** Position après laquelle lire (exclue), ou null pour la première page. */
  apres: PositionCurseur | null;
  limite: number;
  /** À demander à la source : `limite + 1`, pour savoir s'il y a une suite. */
  take: number;
}

export function preparerPage(
  options: { limite?: number; curseur?: string | null },
  secret: string,
): RequetePage {
  const limite = validerLimite(options.limite);
  const apres = options.curseur ? decoderCurseur(options.curseur, secret) : null;
  return { apres, limite, take: limite + 1 };
}

export interface PageCurseur<T> {
  lignes: T[];
  suite: boolean;
  curseurSuivant: string | null;
}

/**
 * Construit la page depuis les lignes lues (triées, au plus `take`).
 * Une ligne en trop signale la suite ; elle n'est pas rendue.
 */
export function construirePage<T>(
  lues: readonly T[],
  requete: Pick<RequetePage, "limite">,
  position: (ligne: T) => PositionCurseur,
  secret: string,
): PageCurseur<T> {
  validerLimite(requete.limite);
  if (lues.length > requete.limite + 1) {
    throw new RangeError("La source a rendu plus de lignes que demandé");
  }
  const suite = lues.length > requete.limite;
  const lignes = lues.slice(0, requete.limite);
  const derniere = lignes[lignes.length - 1];
  return {
    lignes,
    suite,
    curseurSuivant:
      suite && derniere !== undefined ? encoderCurseur(position(derniere), secret) : null,
  };
}

/** Compare deux positions : négatif si a précède b. Ordre `(cle, id)`. */
export function comparerPositions(a: PositionCurseur, b: PositionCurseur): number {
  if (typeof a.cle !== typeof b.cle) {
    throw new CurseurInvalideError("Clés de tri de types différents");
  }
  if (a.cle !== b.cle) return a.cle < b.cle ? -1 : 1;
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

/** Vrai si `p` vient strictement après `apres` (ou si `apres` est null). */
export function vientApres(p: PositionCurseur, apres: PositionCurseur | null): boolean {
  return apres === null || comparerPositions(p, apres) > 0;
}
