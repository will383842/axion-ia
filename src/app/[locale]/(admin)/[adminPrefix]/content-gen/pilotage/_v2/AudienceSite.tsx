// Onglet « Prospects » : l'audience du site, telle que la mesure Plausible la montre (cadre intégré).
// Composant serveur. Rien n'est recalculé ici : c'est le tableau de bord partagé de Plausible.

import { AdminCard } from "@/components/admin/ui";

export interface DonneesAudience {
  /** Lien partagé du tableau de bord (absent : non configuré). */
  readonly lienPartage: string | undefined;
  readonly domaine: string;
  readonly adresseOutil: string;
}

export function AudienceSite({ audience }: { readonly audience: DonneesAudience }) {
  const { lienPartage, domaine, adresseOutil } = audience;
  return (
    <AdminCard>
      <h2 id="pro-audience" className="text-base font-semibold">
        Audience du site
      </h2>
      {lienPartage ? (
        <>
          <p className="admin-meta-block">
            Tableau de bord en direct · domaine <code>{domaine}</code> ·{" "}
            <a href={adresseOutil} target="_blank" rel="noopener noreferrer" className="admin-link">
              Ouvrir en plein écran ↗
            </a>
          </p>
          <iframe
            src={lienPartage}
            loading="lazy"
            title="Tableau de bord de l'audience du site"
            className="mt-[var(--space-admin-3)] h-[1200px] w-full rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)]"
          />
        </>
      ) : (
        <>
          <p className="admin-meta-block">Tableau de bord intégré non configuré.</p>
          <p className="admin-meta-block">
            <strong>Pour l&apos;activer :</strong> ouvrir{" "}
            <a href={adresseOutil} target="_blank" rel="noopener noreferrer" className="admin-link">
              Plausible
            </a>{" "}
            → réglages du site → <em>Visibility</em> → <em>Add a shared link</em>, copier
            l&apos;adresse générée dans la variable serveur <code>PLAUSIBLE_SHARED_LINK</code>, puis
            redémarrer l&apos;application.
          </p>
        </>
      )}
    </AdminCard>
  );
}
