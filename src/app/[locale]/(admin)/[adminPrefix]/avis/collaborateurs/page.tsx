// File des avis COLLABORATEURS (console). Séparée des avis clients : aucun compteur cumulé,
// aucun onglet commun. Garde de rôle explicite (la session seule ne suffit pas).

import Link from "next/link";
import { AccesRefuse } from "@/components/admin/ui/AccesRefuse";
import { gardeRole } from "@/server/auth/garde-page";
import { peutOuvrirLesAvis } from "@/server/auth/habilitations";
import { AdminPageShell, AdminPageHeader, AdminCard, AdminBadge } from "@/components/admin/ui";
import { AvisSousMenu } from "../_composants/AvisSousMenu";
import { listerAvisCollaborateurs } from "@/features/admin-avis-collaborateurs/actions";

export const dynamic = "force-dynamic";

const STATUTS = [
  ["pending", "En attente"],
  ["published", "Publiés"],
  ["hidden", "Masqués"],
  ["rejected", "Refusés"],
  ["archived", "Archivés"],
] as const;

const DATE_FMT = new Intl.DateTimeFormat("fr-FR", {
  timeZone: "Europe/Paris",
  dateStyle: "medium",
});

interface PageProps {
  params: Promise<{ adminPrefix: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}

export default async function AvisCollaborateursPage({ params, searchParams }: PageProps) {
  const { adminPrefix } = await params;
  const sp = await searchParams;
  const acces = await gardeRole(`/fr/${adminPrefix}/login`, peutOuvrirLesAvis);
  if (!acces.autorise) {
    return <AccesRefuse motif={acces.motif} retourHref={`/fr/${adminPrefix}`} />;
  }
  const role = acces.role;

  const statut = STATUTS.some(([c]) => c === sp.statut) ? sp.statut : "pending";
  const page = sp.page ? Math.max(1, parseInt(sp.page, 10) || 1) : 1;
  const { items, total, compteurs, pageSize } = await listerAvisCollaborateurs(statut, page);
  const base = `/fr/${adminPrefix}/avis/collaborateurs`;
  const pages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <AdminPageShell width="full">
      <AdminPageHeader
        title="Avis collaborateurs"
        description="File séparée des avis clients : jamais dans leur note ni leurs étoiles."
        actions={
          <Link href={`/fr/${adminPrefix}/avis`} className="admin-button-ghost">
            Avis clients
          </Link>
        }
      />
      <AvisSousMenu adminPrefix={adminPrefix} role={role} />
      <nav aria-label="Statut" className="mb-4 flex flex-wrap gap-2">
        {STATUTS.map(([code, libelle]) => (
          <Link
            key={code}
            href={`${base}?statut=${code}`}
            aria-current={code === statut ? "page" : undefined}
            className={code === statut ? "admin-button" : "admin-button-ghost"}
          >
            {libelle} ({compteurs[code] ?? 0})
          </Link>
        ))}
      </nav>

      <AdminCard>
        {items.length === 0 ? (
          <p className="admin-meta-small">Aucun avis collaborateur dans cet état.</p>
        ) : (
          <ul className="divide-y divide-[color:var(--color-admin-border)]">
            {items.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center gap-3 py-3">
                <Link href={`${base}/${a.id}`} className="font-medium underline">
                  {a.auteurPrenom} {a.auteurInitiale}
                </Link>
                <AdminBadge tone={a.status === "published" ? "success" : "warning"}>
                  {a.note}/5
                </AdminBadge>
                <span className="admin-meta-small">{a.titre ?? "Sans titre"}</span>
                <span className="admin-meta-small ml-auto">
                  Reçu le {DATE_FMT.format(a.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </AdminCard>
      {pages > 1 ? (
        <p className="admin-meta-small mt-3">
          Page {page} sur {pages}
          {page > 1 ? (
            <>
              {" · "}
              <Link href={`${base}?statut=${statut}&page=${page - 1}`}>Précédente</Link>
            </>
          ) : null}
          {page < pages ? (
            <>
              {" · "}
              <Link href={`${base}?statut=${statut}&page=${page + 1}`}>Suivante</Link>
            </>
          ) : null}
        </p>
      ) : null}
    </AdminPageShell>
  );
}
