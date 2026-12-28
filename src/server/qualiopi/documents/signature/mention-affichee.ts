/**
 * LA comparaison entre la mention affichée à l'écran et celle que la signature va sceller.
 *
 * 🔴 La version scellée prouve le texte que la personne a LU. Une page restée ouverte pendant une
 * mise en ligne montre l'ancien texte alors que le serveur scelle sa version courante : sans
 * comparaison, la preuve porterait un texte jamais vu. L'écran transmet donc la version qu'il
 * affiche ; absente ou différente, l'action refuse AVANT toute écriture et tout code consommé.
 *
 * La version reçue ne sert QU'À refuser : la version scellée reste toujours celle du serveur.
 *
 * Sans objet pour une pièce papier numérisée par l'organisme (aucune mention lue à l'écran).
 */
import { z } from "zod";

/** Champ d'entrée commun. Facultatif : une page d'avant ce contrôle n'envoie rien, et est refusée. */
export const champMentionVersionAffichee = z.string().max(40).optional();

export interface RefusMentionPerimee {
  ok: false;
  raison: "mention_perimee";
  message: string;
}

/** `null` si la page affiche la version attendue ; sinon le refus à rendre tel quel. */
export function refusSiMentionPerimee(
  affichee: string | undefined,
  attendue: string,
): RefusMentionPerimee | null {
  if (affichee === attendue) return null;
  return {
    ok: false,
    raison: "mention_perimee",
    message: "Cette page a été mise à jour. Rechargez-la, relisez la mention, puis signez.",
  };
}
