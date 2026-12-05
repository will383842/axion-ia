import { renvoyerNotificationResiliationAction } from "@/features/apporteurs-reseau/actions-commissions";

/**
 * L'e-mail de notification de la résiliation n'est pas parti : on le dit, et on propose de le
 * renvoyer (même clé de journal : jamais de doublon). Il est aussi renvoyé chaque jour, seul.
 */
export function RenvoiNotificationResiliation({ apporteurId }: { apporteurId: string }) {
  return (
    <span className="mt-[var(--space-admin-2)] block">
      <strong>L&apos;e-mail de notification n&apos;est pas parti</strong> : l&apos;apporteur
      n&apos;est pas encore prévenu par e-mail. Il est renvoyé automatiquement chaque jour.{" "}
      <form action={renvoyerNotificationResiliationAction} className="inline">
        <input type="hidden" name="apporteurId" value={apporteurId} />
        <button type="submit" className="admin-button-secondary">
          Renvoyer l&apos;e-mail maintenant
        </button>
      </form>
    </span>
  );
}
