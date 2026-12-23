/**
 * Lecture (jamais émission) d'un nœud JSON-LD d'annonce, pour le contrôle après publication (N11).
 * Placé ici parce que la garde globale n'autorise le littéral du type d'annonce que dans
 * `src/lib/seo/job-posting*.ts` (test plus-d-offre-d-emploi-google-pour-les-apporteurs).
 */
export function estNoeudAnnonce(noeud: Readonly<Record<string, unknown>>): boolean {
  const t = noeud["@type"];
  return t === "JobPosting" || (Array.isArray(t) && t.includes("JobPosting"));
}
