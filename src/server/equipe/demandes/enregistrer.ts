/**
 * Point d'appel de l'enregistrement d'une demande venue d'une page de collaborateur.
 *
 * [E1a] Corps provisoire : la signature est celle que la fiche E2 reprend à l'identique et
 * remplace. Rien n'est écrit ni envoyé ici ; `informe` vaut toujours `false`, de sorte
 * qu'aucun écran ne affirme une information qui n'a pas eu lieu.
 */

export interface MembreDemande {
  id: string;
  slug: string;
  prenom: string;
  apporteurReseauId: string | null;
  publicationConsentVersion: string | null;
}

export interface ArgsEnregistrerDemandePage {
  submissionId: string;
  membre: MembreDemande;
  /** 14 chiffres validés, ou `null`. */
  siret: string | null;
  rappelSouhaite: boolean;
  contact: { nom: string; email: string; telephone: string | null };
  message: string;
  ville: string | null;
  entreprise: string | null;
}

export async function enregistrerDemandePage(
  _args: ArgsEnregistrerDemandePage,
): Promise<{ informe: boolean }> {
  return { informe: false };
}
