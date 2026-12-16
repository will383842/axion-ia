/**
 * Console (RED-4h) : l'administrateur connecté peut-il publier une page malgré l'avis de l'examen ?
 * Vrai seulement s'il est administrateur ET que son identifiant figure dans `equipe.publication_forcee.autorises`.
 * Liste vide, absente, illisible ou erreur = personne. Ne lève jamais.
 */
import { exigerAdministrateur } from "@/server/equipe-garde";
import { lireAutorisesForcage } from "@/server/equipe/interrupteurs";

export async function peutForcerPublication(): Promise<boolean> {
  try {
    const admin = await exigerAdministrateur();
    return (await lireAutorisesForcage()).includes(admin.userId);
  } catch {
    return false;
  }
}
