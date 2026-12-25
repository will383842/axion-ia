/**
 * Le seul passage des trois textes libres du journal des déclarations d'appel (`team_member_demande_appels`) :
 * `personne_jointe`, `note` et `controle_motif`. Chacun est CHIFFRÉ par `chiffrerParole` (qui lève sans clé, jamais de
 * repli en clair) et BORNÉ en longueur avant d'être écrit. Tout futur écrivain du journal passe par ici ; il n'appelle
 * ni `encryptPii` ni `chiffrerParole` de son côté.
 *
 * Une valeur trop longue est REFUSÉE (erreur), jamais coupée en silence : couper une note changerait ce que la
 * personne a déclaré. Une valeur vide ou faite de blancs devient `null` (colonne vide, rien à chiffrer).
 */
import { chiffrerParole } from "@/lib/chiffrer-parole";

/** Bornes en caractères, après retrait des blancs aux extrémités. */
export const MAX_PERSONNE_JOINTE = 120;
export const MAX_NOTE_APPEL = 1000;
export const MAX_CONTROLE_MOTIF = 500;

export class ParoleAppelTropLongue extends Error {
  constructor(
    readonly champ: ChampParoleAppel,
    readonly max: number,
  ) {
    super(`[parole-appel] ${champ} dépasse ${max} caractères : refusé.`);
    this.name = "ParoleAppelTropLongue";
  }
}

export type ChampParoleAppel = "personneJointe" | "note" | "controleMotif";

const BORNES: Readonly<Record<ChampParoleAppel, number>> = {
  personneJointe: MAX_PERSONNE_JOINTE,
  note: MAX_NOTE_APPEL,
  controleMotif: MAX_CONTROLE_MOTIF,
};

/** Un texte libre du journal, prêt à écrire : `null` si vide, sinon chiffré. Lève si trop long ou sans clé. */
export function preparerParoleAppel(champ: ChampParoleAppel, texte: string | null | undefined) {
  if (texte === null || texte === undefined) return null;
  const propre = texte.trim();
  if (propre === "") return null;
  const max = BORNES[champ];
  if (propre.length > max) throw new ParoleAppelTropLongue(champ, max);
  return chiffrerParole(propre);
}

/** Les trois colonnes d'un coup, au nom des colonnes Prisma du journal. */
export function preparerParolesAppel(entree: {
  readonly personneJointe?: string | null;
  readonly note?: string | null;
  readonly controleMotif?: string | null;
}): { personneJointe: string | null; note: string | null; controleMotif: string | null } {
  return {
    personneJointe: preparerParoleAppel("personneJointe", entree.personneJointe),
    note: preparerParoleAppel("note", entree.note),
    controleMotif: preparerParoleAppel("controleMotif", entree.controleMotif),
  };
}
