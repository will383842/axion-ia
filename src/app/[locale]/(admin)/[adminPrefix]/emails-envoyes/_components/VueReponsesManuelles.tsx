// « Écrits à la main » — les réponses rédigées par l'équipe (demandes et candidatures).
//
// Composant serveur sans état : affichable sans session, donc testable. Chaque ligne mène à la
// FICHE (demande ou candidature), où le texte envoyé se lit déjà.

import Link from "next/link";
import {
  AdminBadge,
  AdminEmptyState,
  AdminPageHeader,
  AdminPagination,
} from "@/components/admin/ui";
import { FENETRES_EMAILS } from "@/features/admin-emails/query";
import {
  LIBELLE_STATUT_REPONSE,
  PAGES_MAX,
  TAILLE_PAGE,
  type LigneReponse,
  type ListeReponses,
  type SourceReponse,
  type StatutReponse,
} from "@/features/admin-emails/reponses-manuelles";

const PUCE = "min-h-11 inline-flex items-center";

export function lireStatutReponse(brut: string | undefined): StatutReponse | undefined {
  return brut !== undefined && Object.prototype.hasOwnProperty.call(LIBELLE_STATUT_REPONSE, brut)
    ? (brut as StatutReponse)
    : undefined;
}

export type Origine = "journal" | "manuelles";

/** Les deux onglets. `nombre` à `null` : le compte est illisible, le libellé s'en passe. */
export function OngletsEmails({
  adminPrefix,
  actif,
  fenetre,
  nombre,
}: {
  adminPrefix: string;
  actif: Origine;
  fenetre: number;
  nombre: number | null;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/emails-envoyes?fenetre=${fenetre}`;
  const onglets: ReadonlyArray<{ cle: Origine; href: string; libelle: string }> = [
    { cle: "journal", href: base, libelle: "Journal automatique" },
    {
      cle: "manuelles",
      href: `${base}&origine=manuelles`,
      libelle: nombre === null ? "Écrits à la main" : `Écrits à la main (${nombre})`,
    },
  ];
  return (
    <nav aria-label="Origine des e-mails" className="flex flex-wrap gap-[var(--space-admin-2)]">
      {onglets.map((o) => (
        <Link
          key={o.cle}
          href={o.href}
          className={`${o.cle === actif ? "admin-button admin-button-sm" : "admin-button-ghost"} ${PUCE}`}
          aria-current={o.cle === actif ? "page" : undefined}
        >
          {o.libelle}
        </Link>
      ))}
    </nav>
  );
}

const SOURCES: Readonly<Record<SourceReponse, { libelle: string; chemin: string }>> = {
  demande: { libelle: "Demande", chemin: "submissions" },
  candidature: { libelle: "Candidature", chemin: "contacts/candidatures" },
};

const quand = (d: Date): string =>
  d.toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    dateStyle: "short",
    timeStyle: "short",
  });

const hrefFiche = (adminPrefix: string, l: LigneReponse): string =>
  `/fr/${adminPrefix}/${SOURCES[l.source].chemin}/${l.parentId}`;

export function VueReponsesManuelles({
  liste,
  adminPrefix,
  fenetre,
  statut,
  recherche,
}: {
  liste: ListeReponses;
  adminPrefix: string;
  fenetre: number;
  statut: StatutReponse | undefined;
  recherche: string | undefined;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/emails-envoyes`;
  const lien = (jours: number, s: StatutReponse | undefined): string => {
    const p = new URLSearchParams({ origine: "manuelles", fenetre: String(jours) });
    if (s) p.set("statut", s);
    if (recherche) p.set("destinataire", recherche);
    return `${base}?${p.toString()}`;
  };
  const puce = (on: boolean): string =>
    `${on ? "admin-button admin-button-sm" : "admin-button-ghost"} ${PUCE}`;
  const pages = Math.min(PAGES_MAX, Math.max(1, Math.ceil(liste.total / TAILLE_PAGE)));

  return (
    <>
      <AdminPageHeader
        title="E-mails envoyés"
        description="Les réponses écrites à la main aux demandes et aux candidatures. Ouvrez la fiche pour lire le texte envoyé."
        actions={
          <nav aria-label="Période" className="flex flex-wrap gap-[var(--space-admin-2)]">
            {FENETRES_EMAILS.map((f) => (
              <Link
                key={f.jours}
                href={lien(f.jours, statut)}
                className={puce(f.jours === fenetre)}
              >
                {f.libelle}
              </Link>
            ))}
          </nav>
        }
      />

      <OngletsEmails
        adminPrefix={adminPrefix}
        actif="manuelles"
        fenetre={fenetre}
        nombre={liste.total}
      />

      <nav
        aria-label="Statut"
        className="mt-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-2)]"
      >
        <Link href={lien(fenetre, undefined)} className={puce(statut === undefined)}>
          Tous
        </Link>
        {(Object.keys(LIBELLE_STATUT_REPONSE) as StatutReponse[]).map((s) => (
          <Link key={s} href={lien(fenetre, s)} className={puce(statut === s)}>
            {LIBELLE_STATUT_REPONSE[s]}
          </Link>
        ))}
      </nav>

      <form
        method="get"
        action={base}
        className="mt-[var(--space-admin-4)] flex flex-wrap items-end gap-[var(--space-admin-3)]"
      >
        <input type="hidden" name="origine" value="manuelles" />
        <input type="hidden" name="fenetre" value={String(fenetre)} />
        {statut ? <input type="hidden" name="statut" value={statut} /> : null}
        <label className="flex flex-col gap-[var(--space-admin-1)]">
          <span className="admin-meta-small">Destinataire (adresse complète)</span>
          <input
            type="search"
            name="destinataire"
            defaultValue={recherche ?? ""}
            placeholder="prenom.nom@exemple.fr"
            className="admin-input"
            style={{ minWidth: "18rem" }}
          />
        </label>
        <button type="submit" className="admin-button admin-button-sm">
          Filtrer
        </button>
      </form>

      {liste.rechercheNonApplicable ? (
        <p className="admin-alert admin-alert-warning mt-[var(--space-admin-3)]">
          <span>
            La recherche ne marche qu&apos;avec une adresse complète : elle n&apos;a pas été
            appliquée.
          </span>
        </p>
      ) : null}
      {liste.pageBornee ? (
        <p className="admin-alert admin-alert-info mt-[var(--space-admin-3)]">
          <span>Page limitée à {PAGES_MAX}. Réduisez la période pour voir le reste.</span>
        </p>
      ) : null}

      <section className="mt-[var(--space-admin-5)]">
        {liste.lignes.length === 0 ? (
          <AdminEmptyState
            title="Aucune réponse sur cette sélection"
            description="Élargissez la période ou retirez un filtre."
          />
        ) : (
          <ul className="m-0 flex list-none flex-col gap-[var(--space-admin-3)] p-0">
            {liste.lignes.map((l) => (
              <li
                key={`${l.source}-${l.id}`}
                className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)]"
              >
                <div className="flex flex-wrap items-center gap-[var(--space-admin-2)]">
                  <AdminBadge tone="neutral">{SOURCES[l.source].libelle}</AdminBadge>
                  <AdminBadge
                    tone={
                      l.statut === "envoye"
                        ? "success"
                        : l.statut === "en_attente"
                          ? "neutral"
                          : "warning"
                    }
                  >
                    {LIBELLE_STATUT_REPONSE[l.statut]}
                  </AdminBadge>
                  <span className="admin-meta-small">
                    {quand(l.date)} · par {l.auteur}
                  </span>
                </div>
                <p className="mt-[var(--space-admin-2)] mb-0">
                  <Link href={hrefFiche(adminPrefix, l)} className="admin-link font-semibold">
                    {l.sujet}
                  </Link>
                </p>
                <span className="admin-meta-small break-all">{l.destinataire}</span>
              </li>
            ))}
          </ul>
        )}
        {pages > 1 ? (
          <AdminPagination
            page={liste.page}
            totalPages={pages}
            baseHref={base}
            preservedParams={{
              origine: "manuelles",
              fenetre: String(fenetre),
              statut,
              destinataire: recherche,
            }}
          />
        ) : null}
      </section>
    </>
  );
}
