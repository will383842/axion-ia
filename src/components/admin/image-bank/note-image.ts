/**
 * Note SEO d'une image. L'import pose 0 faute de note : 0 ou `null` veut dire « pas encore notée »,
 * jamais « mauvaise image ».
 */
export function estNotee(score: number | null): score is number {
  return score !== null && score > 0;
}

/** Le vrai score, mis en forme par l'écran, ou « pas encore notée ». */
export function libelleNote(score: number | null, vraiScore: (score: number) => string): string {
  return estNotee(score) ? vraiScore(score) : "pas encore notée";
}
