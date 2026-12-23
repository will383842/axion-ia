import Link from "next/link";

import { AdminPageShell } from "@/components/admin/ui/AdminPageShell";

/**
 * L'écran qui DIT qu'il s'agit d'une question de droits.
 *
 * 🔴 P7, question 3 : « un écran vide pour cause de droits dit-il que c'est une
 * question de droits ? » La réponse était **non**. Les pages fermées
 * redirigeaient vers `/login`, sans un mot — y compris pour une session
 * parfaitement valide. Une secrétaire à qui l'on demande « où en est ce
 * devis ? » se retrouvait sur un écran de connexion **alors qu'elle était
 * connectée**, sans pouvoir distinguer une adresse erronée, une fiche supprimée,
 * et un refus.
 *
 * Un refus silencieux ne protège rien de plus qu'un refus expliqué : la personne
 * a déjà passé l'authentification. Il coûte seulement un appel au support.
 */
export function AccesRefuse({
  motif,
  retourHref,
}: {
  /** Phrase qui NOMME le rôle et ce qui manque — vient de `gardePage`. */
  motif: string;
  /** Où renvoyer la personne : un écran qu'elle peut réellement ouvrir. */
  retourHref: string;
}) {
  return (
    <AdminPageShell>
      <div className="mx-auto max-w-xl py-[var(--space-admin-8)] text-center">
        {/* SVG en ligne (tracé de `ShieldAlert`, lucide) : composant SERVEUR, sans embarquer le
            socle client de lucide dans le chunk de chaque page de la console. */}
        <svg
          aria-hidden="true"
          xmlns="http://www.w3.org/2000/svg"
          width="24"
          height="24"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="lucide lucide-shield-alert mx-auto mb-[var(--space-admin-4)] h-10 w-10 text-[color:var(--color-admin-warning-fg)]"
        >
          <path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z" />
          <path d="M12 8v4" />
          <path d="M12 16h.01" />
        </svg>
        <h1 className="text-[length:var(--text-admin-xl)] font-semibold text-[color:var(--color-admin-fg)]">
          Cet écran ne vous est pas ouvert
        </h1>
        <p className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-base)] text-[color:var(--color-admin-fg-soft)]">
          {motif}
        </p>
        <p className="mt-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          Ce n&apos;est pas une erreur de votre part : votre session est valide.
        </p>
        <Link
          href={retourHref}
          className="mt-[var(--space-admin-5)] inline-flex items-center rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] px-[var(--space-admin-4)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg)] hover:bg-[color:var(--color-admin-bg)]"
        >
          Revenir à mon tableau de bord
        </Link>
      </div>
    </AdminPageShell>
  );
}
