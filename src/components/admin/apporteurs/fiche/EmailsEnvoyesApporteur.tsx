// Fiche apporteur : section « E-mails envoyés » (lecture seule, aucun bouton d'envoi ni de renvoi).
//
// Composant SERVEUR, sans lecture : la fiche (qui a vérifié le rôle) lui donne les lignes. Aucune
// adresse n'est montrée ici ; la copie conservée s'ouvre dans le journal.

import Link from "next/link";

import { AdminBadge, AdminCard } from "@/components/admin/ui";
import type { EmailDeLaSectionApporteur } from "@/features/admin-emails/emails-de-l-apporteur";
import { TON_STATUT_EMAIL, libelleStatutLigne } from "@/features/admin-emails/statut-libelles";
import { libelleGabaritApporteur } from "@/features/apporteurs-reseau/libelle-gabarit";

const dateHeure = (d: Date) =>
  d.toLocaleString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Paris",
  });

export function EmailsEnvoyesApporteur({
  emails,
  tronque = false,
  panne = false,
  apporteurId,
  base,
}: {
  emails: readonly EmailDeLaSectionApporteur[];
  tronque?: boolean;
  panne?: boolean;
  apporteurId: string;
  /** `/fr/<adminPrefix>` */
  base: string;
}): React.ReactElement {
  const journal = `${base}/emails-envoyes`;
  return (
    <AdminCard as="section">
      <div className="mb-[var(--space-admin-3)] flex flex-wrap items-center justify-between gap-[var(--space-admin-2)]">
        <h2 className="font-semibold">
          E-mails envoyés ({emails.length}
          {tronque ? "+" : ""})
        </h2>
        <Link
          href={`${journal}?fenetre=0&apporteur=${encodeURIComponent(apporteurId)}`}
          className="admin-link"
        >
          Voir tout
        </Link>
      </div>
      {panne ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Le journal des e-mails est illisible pour l&apos;instant.
        </p>
      ) : emails.length === 0 ? (
        <p className="text-[color:var(--color-admin-fg-muted)]">
          Aucun e-mail envoyé à cet apporteur pour l&apos;instant.
        </p>
      ) : (
        <ul className="flex flex-col divide-y divide-[color:var(--color-admin-border)]">
          {emails.map((e) => (
            <li
              key={e.id}
              data-statut={e.status}
              className="flex flex-wrap items-center justify-between gap-[var(--space-admin-2)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)]"
            >
              <div className="flex min-w-0 flex-col">
                <span className="text-[color:var(--color-admin-fg-muted)]">
                  {dateHeure(e.date)}
                </span>
                <Link href={`${journal}/${e.id}`} className="admin-link font-semibold">
                  {e.objet ?? libelleGabaritApporteur(e.template)}
                </Link>
                {e.motif && e.status !== "sent" ? (
                  <span className="text-[color:var(--color-admin-fg-muted)]">
                    Motif : {e.motif.slice(0, 90)}
                  </span>
                ) : null}
              </div>
              <AdminBadge tone={TON_STATUT_EMAIL[e.status]}>{libelleStatutLigne(e)}</AdminBadge>
            </li>
          ))}
        </ul>
      )}
    </AdminCard>
  );
}
