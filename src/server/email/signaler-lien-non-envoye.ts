// Lien de connexion créé, mais e-mail non mis en file : la personne voit le message générique et
// n'a rien reçu. Partagé par l'espace ressources et l'espace formateur.
//
// Ni adresse, ni lien, ni jeton ici : seul l'identifiant interne du destinataire est tracé.

import { capturerMessage } from "@/lib/observability/sentry-capture";
import type { enqueueEmail } from "@/server/queue/queues";

type RetourEnvoi = Pick<
  Awaited<ReturnType<typeof enqueueEmail>>,
  "enqueued" | "garePourValidation" | "retenu" | "essaiBloque" | "corbeilleIndisponible"
>;

/**
 * Lit le retour d'`enqueueEmail`. Une retenue voulue (liste de suppression, session d'essai) n'est
 * pas une panne : journal seul. Tout autre refus alerte Sentry.
 */
export function signalerLienNonEnvoye(
  envoi: RetourEnvoi,
  { origine, destinataireId }: { origine: string; destinataireId: string },
): void {
  if (envoi.enqueued || envoi.garePourValidation === true) return;

  const retenue = envoi.retenu ?? (envoi.essaiBloque === true ? "essai" : null);
  if (retenue !== null) {
    console.warn(`[${origine}] e-mail retenu (${retenue}) pour le destinataire ${destinataireId}`);
    return;
  }

  const motif =
    envoi.corbeilleIndisponible === true ? "corbeille_indisponible" : "file_indisponible";
  console.error(
    `[${origine}] lien créé mais e-mail non accepté pour le destinataire ${destinataireId} (${motif}).`,
  );
  capturerMessage("lien de connexion créé mais e-mail non accepté", {
    level: "warning",
    tags: { origine, motif },
    extra: { destinataireId },
  });
}
