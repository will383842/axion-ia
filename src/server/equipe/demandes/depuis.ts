/** [E2] Origine `?depuis=` des liens d'e-mail d'une page : `equipe-<slug>-email` (60 caractères au plus). */
export function depuisEmailEquipe(slug: string): string {
  const complet = `equipe-${slug}-email`;
  return complet.length <= 60 ? complet : "equipe-page-email";
}
