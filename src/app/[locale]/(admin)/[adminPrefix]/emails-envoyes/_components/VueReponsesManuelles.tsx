// Onglet « Écrits à la main » des e-mails envoyés (I3-2) : les réponses écrites à la
// main à une demande ou à une candidature. Chaque ligne mène à la fiche concernée.
// Composant serveur sans état : la page lit la session et la base, ici on affiche.

import Link from "next/link";

import { AdminEmptyState, AdminPageHeader, AdminPagination } from "@/components/admin/ui";
import { FENETRES_EMAILS } from "@/features/admin-emails/query";
import {
  LIBELLE_STATUT_REPONSE,
  PAGES_MAX,
  TAILLE_PAGE,
  type ListeReponses,
  type SourceReponse,
  type StatutReponse,
} from "@/features/admin-emails/reponses-manuelles";

import { OngletsEmails } from "./VueEmails";

/** Le statut reçu de l'adresse : liste fermée, toute autre valeur est ignorée. */
export function lireStatutReponse(brut: string | undefined): StatutReponse | undefined {
  return brut !== undefined && Object.prototype.hasOwnProperty.call(LIBELLE_STATUT_REPONSE, brut)
    ? (brut as StatutReponse)
    : undefined;
}

const PUCE = "min-h-11 inline-flex items-center";

const LIBELLE_SOURCE: Readonly<Record<SourceReponse, string>> = {
  demande: "Demande",
  candidature: "Candidature",
};

/** La fiche d'où la réponse a été écrite. */
const DOSSIER: Readonly<Record<SourceReponse, string>> = {
  demande: "contacts/messages",
  candidature: "contacts/candidatures",
};

const dateParis = (d: Date): string =>
  new Date(d).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });

export interface FiltresOnglet {
  jours: number;
  statut: StatutReponse | undefined;
  recherche: string | null;
}

export function VueReponsesManuelles({
  liste,
  filtres,
  adminPrefix,
}: {
  liste: ListeReponses;
  filtres: FiltresOnglet;
  adminPrefix: string;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/emails-envoyes`;
  const parametres = (f: FiltresOnglet): Record<string, string> => ({
    origine: "manuelles",
    fenetre: String(f.jours),
    ...(f.statut ? { statut: f.statut } : {}),
    ...(f.recherche ? { destinataire: f.recherche } : {}),
  });
  const lien = (modif: Partial<FiltresOnglet>): string =>
    `${base}?${new URLSearchParams(parametres({ ...filtres, ...modif })).toString()}`;
  const classePuce = (active: boolean): string =>
    `${active ? "admin-button admin-button-sm" : "admin-button-ghost"} ${PUCE}`;
  const statuts = Object.keys(LIBELLE_STATUT_REPONSE) as StatutReponse[];

  return (
    <>
      <AdminPageHeader
        title="E-mails envoyés"
        description="Les réponses écrites à la main, aux demandes et aux candidatures. Cliquez une ligne pour ouvrir la fiche."
        actions={
          <nav aria-label="Période" className="flex flex-wrap gap-[var(--space-admin-2)]">
            {FENETRES_EMAILS.map((f) => (
              <Link
                key={f.jours}
                href={lien({ jours: f.jours })}
                className={classePuce(f.jours === filtres.jours)}
                aria-current={f.jours === filtres.jours ? "page" : undefined}
              >
                {f.libelle}
              </Link>
            ))}
          </nav>
        }
      />
      <OngletsEmails
        actif="manuelles"
        jours={filtres.jours}
        nbManuelles={liste.total}
        adminPrefix={adminPrefix}
      />

      <form
        method="get"
        action={base}
        className="mt-[var(--space-admin-5)] flex flex-wrap items-end gap-[var(--space-admin-3)]"
      >
        <input type="hidden" name="origine" value="manuelles" />
        <input type="hidden" name="fenetre" value={String(filtres.jours)} />
        {filtres.statut ? <input type="hidden" name="statut" value={filtres.statut} /> : null}
        <label className="flex max-w-full min-w-0 flex-col gap-[var(--space-admin-1)]">
          <span className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            Destinataire (adresse complète)
          </span>
          <input
            type="search"
            name="destinataire"
            defaultValue={filtres.recherche ?? ""}
            placeholder="prenom.nom@exemple.fr"
            className="admin-input max-w-full"
          />
        </label>
        <button type="submit" className="admin-button admin-button-sm">
          Filtrer
        </button>
        {filtres.recherche ? (
          <Link href={lien({ recherche: null })} className="admin-link">
            Effacer le destinataire
          </Link>
        ) : null}
      </form>

      <nav
        aria-label="Statut"
        className="mt-[var(--space-admin-4)] flex flex-wrap gap-[var(--space-admin-2)]"
      >
        <Link href={lien({ statut: undefined })} className={classePuce(!filtres.statut)}>
          Tous
        </Link>
        {statuts.map((s) => (
          <Link
            key={s}
            href={lien({ statut: s })}
            className={classePuce(filtres.statut === s)}
            aria-current={filtres.statut === s ? "page" : undefined}
          >
            {LIBELLE_STATUT_REPONSE[s]}
          </Link>
        ))}
      </nav>

      {liste.rechercheNonApplicable ? (
        <p className="admin-alert admin-alert-warning mt-[var(--space-admin-3)]">
          <span>
            La recherche ne marche qu&apos;avec une adresse complète : elle n&apos;a pas été
            appliquée.
          </span>
        </p>
      ) : null}
      {liste.pageBornee ? (
        <p className="admin-alert admin-alert-warning mt-[var(--space-admin-3)]">
          <span>
            Page limitée à {PAGES_MAX} : resserrez la période ou le statut pour voir plus ancien.
          </span>
        </p>
      ) : null}

      {liste.lignes.length === 0 ? (
        <div className="mt-[var(--space-admin-5)]">
          <AdminEmptyState title="Aucune réponse écrite à la main sur cette sélection." />
        </div>
      ) : (
        <ul className="mt-[var(--space-admin-5)] flex list-none flex-col gap-[var(--space-admin-3)] p-0">
          {liste.lignes.map((l) => (
            <li
              key={`${l.source}-${l.id}`}
              className="min-w-0 rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)]"
            >
              <Link
                href={`/fr/${adminPrefix}/${DOSSIER[l.source]}/${l.parentId}`}
                className="admin-link text-[length:var(--text-admin-base)] font-semibold break-words"
              >
                {l.sujet}
              </Link>
              <p className="admin-meta-small mb-0 break-all">{l.destinataire}</p>
              <p className="admin-meta-small mb-0">
                {dateParis(l.date)} · {LIBELLE_STATUT_REPONSE[l.statut]} · {l.auteur} ·{" "}
                {LIBELLE_SOURCE[l.source]}
              </p>
            </li>
          ))}
        </ul>
      )}

      <AdminPagination
        page={liste.page}
        totalPages={Math.min(PAGES_MAX, Math.ceil(liste.total / TAILLE_PAGE))}
        baseHref={base}
        preservedParams={parametres(filtres)}
      />
    </>
  );
}
