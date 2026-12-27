// Travail lancé APRÈS la réponse au visiteur, pour les demandes de lien d'accès.
//
// Chercher une adresse, créer un accès et mettre un e-mail en file prend du temps, et seulement
// quand l'adresse est connue : attendu avant de répondre, ce temps disait si l'adresse existe.
// `after()` (next/server) lance le travail une fois la réponse partie ; au SIGTERM, le serveur
// attend les rappels en cours (cf. `src/server/notifications/apres-reponse.ts`).
//
// Réservé aux requêtes web : ne pas l'importer depuis le worker.

import { after } from "next/server";
import { capturerException } from "@/lib/observability/sentry-capture";

/**
 * Programme `travail` après la réponse. Ne lève jamais, n'attend jamais.
 *
 * Un échec est journalisé (sans le message d'erreur, qui peut citer l'adresse demandée) et remonté
 * à Sentry. Hors d'une requête (`after` refuse), le travail part quand même, détaché.
 */
export function executerApresReponse(travail: () => Promise<void>, origine: string): void {
  const executer = async (): Promise<void> => {
    try {
      await travail();
    } catch (err) {
      const nature = err instanceof Error ? err.name : "erreur inconnue";
      console.error(`[${origine}] travail après la réponse en échec : ${nature}`);
      capturerException(err, { tags: { step: "apres-reponse", origine } });
    }
  };
  try {
    after(executer);
  } catch {
    void executer();
  }
}
