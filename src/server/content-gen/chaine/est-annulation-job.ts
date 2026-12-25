/**
 * Vrai pour l'erreur d'annulation d'un job (`JobAnnuleError`, queue/lib/annulation-job.ts). Reconnue
 * par son nom pour ne pas lier ce module à la base : elle doit traverser l'équipe telle quelle,
 * jamais devenir une « erreur transitoire » (relance payante) ni un résultat « à relire ».
 */
export function estAnnulationJob(err: unknown): boolean {
  return err instanceof Error && err.name === "JobAnnuleError";
}
