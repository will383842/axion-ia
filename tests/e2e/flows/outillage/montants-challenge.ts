/**
 * Aucun montant de prime n'est toléré sur la page publique, même celui d'un challenge PUBLIÉ : le HTML est rendu tel
 * quel au contrôle de l'essai de bout en bout, qui rougit donc sur tout montant autre que la Journée IA et la
 * commission. Le second argument ne sert plus ; il reste pour l'appelant.
 */
export function sansMontantsDuChallenge(html: string, _publies?: unknown): string {
  return html;
}
