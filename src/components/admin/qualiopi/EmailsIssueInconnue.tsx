/**
 * S6-SORTIE — les envois approuvés dont on ne sait pas s'ils sont partis. Composant serveur ;
 * rien n'est rendu quand il n'y en a aucun.
 */

import { AdminBloc } from "@/components/admin/ui/AdminBloc";
import { IssueInconnueBoutons } from "@/components/admin/qualiopi/IssueInconnueBoutons";
import { libelleEmailReglable } from "@/server/email/templates-reglables";
import { listerIssuesInconnues } from "@/server/email/trancher-issue-outbox";

const quand = (d: Date): string =>
  d.toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short", timeZone: "Europe/Paris" });

export async function EmailsIssueInconnue({
  adminPrefix,
}: {
  adminPrefix: string;
}): Promise<React.ReactElement | null> {
  const { lignes, fileInjoignable } = await listerIssuesInconnues();
  if (lignes.length === 0) return null;
  return (
    <AdminBloc
      teinte="ambre"
      niveau={2}
      titre="E-mails dont on ne sait pas s'ils sont partis"
      className="mb-[var(--space-admin-6)]"
    >
      <p className="text-[length:var(--text-admin-sm)]">
        L&apos;envoi a été coupé en cours de route. Cherchez chaque e-mail dans ZeptoMail (page
        E-mails envoyés, bouton ZeptoMail, onglet Processed emails), puis dites ce que vous avez
        trouvé. Ces boutons n&apos;envoient rien.
      </p>
      {fileInjoignable && (
        <p role="alert" className="text-[length:var(--text-admin-sm)]">
          La file d&apos;envoi ne répond pas : impossible de vérifier pour le moment. Rechargez la
          page dans quelques minutes.
        </p>
      )}
      <ul className="m-0 flex list-none flex-col gap-[var(--space-admin-4)] p-0">
        {lignes.map((l) => (
          <li key={l.id} className="flex flex-col gap-[var(--space-admin-2)]">
            <p className="m-0 text-[length:var(--text-admin-sm)]">
              <strong>{libelleEmailReglable(l.template)}</strong> — {l.sujet}
              <br />
              Pour {l.recipient}, approuvé le {quand(l.approuveAt)}
            </p>
            <IssueInconnueBoutons
              id={l.id}
              template={l.template}
              adminPrefix={adminPrefix}
              desactive={fileInjoignable}
            />
          </li>
        ))}
      </ul>
    </AdminBloc>
  );
}
