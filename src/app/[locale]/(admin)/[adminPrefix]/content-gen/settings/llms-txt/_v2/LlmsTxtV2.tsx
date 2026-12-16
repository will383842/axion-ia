// llms.txt V2 — lecture seule du vrai contenu servi à /llms.txt.

import { AdminPageShell, AdminPageHeader, AdminCard } from "@/components/admin/ui";

interface Props {
  /** Texte réellement produit pour /llms.txt ; `null` si indisponible. */
  content: string | null;
}

export function LlmsTxtV2({ content }: Props): React.ReactElement {
  return (
    <AdminPageShell>
      <AdminPageHeader title="llms.txt" description="Le fichier lu par les assistants IA." />

      <AdminCard>
        <p>
          Ce fichier est produit automatiquement à partir du contenu du site. Il se met à jour tout
          seul : rien à modifier ici.
        </p>
        <p>
          Voir en ligne : <a href="/llms.txt">/llms.txt</a> ·{" "}
          <a href="/llms-full.txt">/llms-full.txt</a>
        </p>
      </AdminCard>

      <AdminCard>
        {content === null ? (
          <p role="status">
            Le texte n’est pas disponible pour le moment. Ouvrez le lien /llms.txt ci-dessus pour le
            lire directement.
          </p>
        ) : (
          <pre
            className="admin-input-mono"
            style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}
          >
            {content}
          </pre>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
