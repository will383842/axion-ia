import { lireAvenantPageActif } from "./depot";

/** Un avenant « Demandes reçues par votre page » proposé attend une réponse (panne : rien). */
export async function avenantPageEnAttente(apporteurId: string): Promise<boolean> {
  try {
    return (await lireAvenantPageActif(apporteurId))?.statut === "propose";
  } catch {
    return false;
  }
}
