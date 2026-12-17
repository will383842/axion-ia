/**
 * Console V10, fiche apporteur : « Renvoyer le lien de son espace ».
 *
 * Réemploie TELLE QUELLE l'action existante (`EnvoiLienDossier` avec `lienEspace`) : aperçu de
 * l'e-mail en lecture, confirmation, envoi, « Révoquer et renvoyer le lien ». Aucune garde ne
 * change : les Server Actions revérifient tout. Même condition d'existence que le bloc de
 * l'onglet Contrat (dossier signé ou à vérifier) ; une fiche retirée du réseau n'envoie plus rien.
 */
import { EnvoiLienDossier, type SuiviEnvoi } from "@/components/admin/apporteurs/fiche/BlocsFiche";

export function RenvoyerLien({
  apporteurId,
  statut,
  retire,
  suivi,
  baseEmailsEnvoyes,
}: {
  apporteurId: string;
  statut: string;
  retire: boolean;
  suivi: SuiviEnvoi;
  baseEmailsEnvoyes: string | null;
}): React.ReactElement | null {
  if (retire || (statut !== "signe" && statut !== "a_verifier")) return null;
  return (
    <details className="mt-[var(--space-admin-3)]">
      <summary className="inline-flex min-h-[44px] cursor-pointer items-center text-[length:var(--text-admin-md)] font-medium underline">
        Renvoyer le lien de son espace
      </summary>
      <div className="mt-[var(--space-admin-3)]">
        <EnvoiLienDossier
          apporteurId={apporteurId}
          lienEspace
          suivi={suivi}
          baseEmailsEnvoyes={baseEmailsEnvoyes}
        />
      </div>
    </details>
  );
}
