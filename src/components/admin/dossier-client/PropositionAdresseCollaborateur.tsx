// V8 : « Cette adresse n'a pas été reprise d'office » — proposition à Will, en un clic. Composant serveur.
// Rien n'est affiché si la personne n'a pas de proposition ; rien n'est envoyé ; l'action relit tout.

import { AdminButton } from "@/components/admin/ui/AdminButton";
import { prisma } from "@/lib/prisma";
import { reprendreAdresseCollaborateurFormAction } from "@/features/dossier-client/actions-collaborateurs";
import { trouverProposition } from "@/features/questionnaire-preaudit/proposition-adresse";

export async function PropositionAdresseCollaborateur({ contactId }: { contactId: string }) {
  const proposition = await trouverProposition(prisma, contactId).catch(() => null);
  if (proposition === null) return null;
  return (
    <form
      action={reprendreAdresseCollaborateurFormAction}
      className="mt-[var(--space-admin-2)] flex flex-wrap items-center gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]"
    >
      <input type="hidden" name="contactId" value={proposition.contactId} />
      <span>
        Le dirigeant a déclaré l&apos;adresse <strong>{proposition.email}</strong> pour cette
        personne. Elle n&apos;a pas été reprise d&apos;office (messagerie grand public ou autre
        domaine que la fiche).
      </span>
      <AdminButton type="submit" variant="secondary">
        Reprendre cette adresse
      </AdminButton>
    </form>
  );
}
