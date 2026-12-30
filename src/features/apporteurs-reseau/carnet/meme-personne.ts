/**
 * Deux fiches au même numéro parlent-elles de la même personne ? Règle de PRUDENCE, pour ne pas envoyer :
 * les mots du nom complet de l'une sont tous chez l'autre, dans n'importe quel ordre (« Jean Dupond »
 * noté d'un bloc, prénom absent, initiale). Deux prénoms différents : un collègue, jamais retenu.
 * Un nom qui ne se déchiffre pas vaut « peut-être ». N'efface JAMAIS à elle seule : le doute est possible.
 * La console s'en sert pour PROPOSER des fiches, qu'un administrateur coche.
 */
import { decryptPii } from "@/lib/pii-crypto";

export interface NomComplet {
  readonly prenom: string | null;
  readonly nom: string | null;
}

/** Les mots du nom complet, ou `null` s'il ne se déchiffre pas. */
function mots(p: NomComplet): string[] | null {
  try {
    return [p.prenom, p.nom]
      .map((v) => decryptPii(v) ?? "")
      .join(" ")
      .normalize("NFD")
      .replace(/\p{M}/gu, "")
      .toLowerCase()
      .split(/[^\p{L}\p{N}]+/u)
      .filter(Boolean);
  } catch {
    return null;
  }
}

const pareil = (x: string, y: string) =>
  x === y || (x.length === 1 && y.startsWith(x)) || (y.length === 1 && x.startsWith(y));

export function peutEtreLaMeme(a: NomComplet, b: NomComplet): boolean {
  const [x, y] = [mots(a), mots(b)];
  if (!x || !y) return true;
  if (x.length === 0 || y.length === 0) return false;
  const [court, long] = x.length <= y.length ? [x, y] : [y, x];
  return court.every((m) => long.some((n) => pareil(m, n)));
}
