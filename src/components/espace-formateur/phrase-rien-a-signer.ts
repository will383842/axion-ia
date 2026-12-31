/**
 * Phrase de l'état « Rien à signer » (REFONTE-502, M4). L'explication du salarié
 * permanent ne s'affiche qu'à un salarié ; statut autre ou inconnu : phrase neutre.
 */
export function phraseRienASigner(statut: string | null | undefined): string {
  return statut === "salarie"
    ? "Aucune pièce ne vous attend. C’est le cas normal si vous êtes salarié permanent et que votre contrat est déjà signé : les lettres de mission ne nomment que les intervenants missionnés."
    : "Aucune pièce à signer ici. Un document reçu par courriel se signe depuis son lien.";
}
