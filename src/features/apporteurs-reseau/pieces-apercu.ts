/**
 * Réseau d'apporteurs — « Ce qui part avec cet e-mail » : la liste des pièces jointes montrée dans
 * l'aperçu de la console AVANT le clic d'envoi.
 *
 * 🔑 Aucune liste recopiée : l'état de chaque annexe vient de `etatDesAnnexes` (documents-joints),
 * la fonction que l'envoi réel utilise pour décider de joindre ou non. L'aperçu ne peut donc pas
 * dire autre chose que l'envoi.
 * 🔒 Jamais de clé de stockage : seulement un nom lisible, un nom de fichier, une taille, un état.
 * Les objets partent au navigateur de l'administrateur tels quels : rien ici ne les identifie.
 *
 * ⚠️ Aucun `server-only` : module pur (calculs et types), lu aussi par les tests.
 */

import { tailleLisible } from "./taille-lisible";
import {
  NOM_CONTRAT_SIGNE,
  etatDesAnnexes,
  tailleDuContratSigne,
  type EtatAnnexe,
  type PieceJointe,
} from "./documents-joints";

export type EtatPieceApercu = "partira" | "absente" | "trop_lourde";

export interface PieceApercu {
  /** Nom lisible, en français (« Fiche des commissions »). */
  nom: string;
  /** Nom du fichier tel que l'apporteur le recevra. */
  fichier: string;
  /** Taille en octets, ou `null` quand elle n'est pas encore connue (contrat fabriqué à l'envoi). */
  taille: number | null;
  etat: EtatPieceApercu;
  /** Phrase d'explication facultative, en français simple. */
  precision?: string;
}

/** Une ligne telle que la console l'affiche : `detail` = « fichier · taille », déjà mis en forme. */
export type LigneApercu = PieceApercu & { detail: string };

export interface PiecesApercu {
  pieces: LigneApercu[];
}

const enLignes = (pieces: PieceApercu[]): PiecesApercu => ({
  pieces: pieces.map((p) => ({
    ...p,
    detail: p.taille === null ? p.fichier : `${p.fichier} · ${tailleLisible(p.taille)}`,
  })),
});

/**
 * Place laissée au contrat, qui n'existe pas encore au moment de l'aperçu de la contresignature
 * (il est fabriqué à l'envoi : quelques centaines de Ko). Même réserve que le script de dépôt.
 */
export const RESERVE_CONTRAT_OCTETS = 1_048_576;

const majuscule = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** « la fiche des commissions » → « Fiche des commissions » (le libellé console sans son article). */
function nomLisible(libelleConsole: string): string {
  return majuscule(libelleConsole.replace(/^(le|la|les|l')\s*/i, ""));
}

export function pieceDepuisAnnexe(e: EtatAnnexe): PieceApercu {
  const base = {
    nom: nomLisible(e.doc.libelleConsole),
    fichier: e.doc.nomFichier,
    taille: e.taille,
  };
  if (e.etat === "presente") return { ...base, etat: "partira" };
  if (e.etat === "trop_lourde")
    return {
      ...base,
      etat: "trop_lourde",
      precision: "trop lourde pour cet e-mail : ne partira pas",
    };
  return {
    ...base,
    etat: "absente",
    precision: "absente du stockage : ne partira pas",
  };
}

/** Contresignature : le contrat des deux parties (fabriqué à l'envoi), puis les annexes. */
export async function piecesApercuContresignature(cleFiche?: string | null): Promise<PiecesApercu> {
  const annexes = await etatDesAnnexes(RESERVE_CONTRAT_OCTETS, false, undefined, cleFiche);
  return enLignes([
    {
      nom: "Contrat signé des deux parties",
      fichier: NOM_CONTRAT_SIGNE,
      taille: null,
      etat: "partira",
      precision: "fabriqué au moment de l'envoi",
    },
    ...annexes.map(pieceDepuisAnnexe),
  ]);
}

/** Renvoi du contrat signé : le contrat déjà archivé, puis les annexes (mêmes règles que l'envoi). */
export async function piecesApercuRenvoiContrat(
  cleContrat: string,
  cleFiche?: string | null,
): Promise<PiecesApercu> {
  const taille = await tailleDuContratSigne(cleContrat);
  const contrat: PieceApercu = {
    nom: "Contrat signé des deux parties",
    fichier: NOM_CONTRAT_SIGNE,
    taille,
    etat: taille === null ? "absente" : "partira",
    ...(taille === null
      ? { precision: "absent du stockage : l'e-mail sera retenu tant qu'il manque" }
      : {}),
  };
  // Comme `piecesDuContratSigne` : contrat illisible = il part seul dans la liste, sans annexe.
  if (taille === null) return enLignes([contrat]);
  const annexes = await etatDesAnnexes(taille, false, undefined, cleFiche);
  return enLignes([contrat, ...annexes.map(pieceDepuisAnnexe)]);
}

/** Lien du dossier : les annexes seules (pas encore de contrat signé). */
export async function piecesApercuLien(): Promise<PiecesApercu> {
  return enLignes((await etatDesAnnexes(0, false)).map(pieceDepuisAnnexe));
}

/** Par défaut : ce que la liste d'envoi porte déjà (noms seuls, jamais la clé). */
export function piecesDepuisJointes(
  attachments: readonly Pick<PieceJointe, "filename">[] | undefined,
): PiecesApercu {
  return enLignes(
    (attachments ?? []).map((p) => ({
      nom: p.filename,
      fichier: p.filename,
      taille: null,
      etat: "partira" as const,
    })),
  );
}
