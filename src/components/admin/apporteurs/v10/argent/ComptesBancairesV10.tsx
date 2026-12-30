/**
 * Console V10 — Argent : « Comptes bancaires » (liste des demandes de changement de compte).
 * Même lecture, mêmes liens, mêmes états que l'ancienne page ; aucun numéro de compte entier.
 */
import Link from "next/link";

import {
  AdminBadge,
  AdminButton,
  AdminCard,
  AdminPageHeader,
  AdminPageShell,
} from "@/components/admin/ui";
import { dateLisible } from "@/features/apporteurs-reseau/changement-email-regles";
import type {
  DemandeConsole,
  EtatConsole,
} from "@/features/apporteurs-reseau/requetes-changements-iban";

const LIBELLE: Record<string, string> = {
  a_confirmer: "À confirmer par l'apporteur",
  confirmee: "Confirmée",
  validee: "Validée",
  refusee: "Refusée",
  opposee: "Contestée par l'apporteur",
  annulee: "Annulée",
  expiree: "Expirée",
};

export function ComptesBancairesV10({
  adminPrefix,
  lignes,
  etat,
  noms = new Map(),
}: {
  /** Vide pour les rôles qui n'ouvrent pas les dossiers. */
  noms?: ReadonlyMap<string, string>;
  adminPrefix: string;
  lignes: ReadonlyArray<DemandeConsole>;
  etat: EtatConsole;
}): React.ReactElement {
  const base = `/fr/${adminPrefix}/apporteurs/changements-de-compte`;
  return (
    <AdminPageShell width="wide">
      <AdminPageHeader
        title="Comptes bancaires"
        description="L'apporteur confirme sa demande, puis seul le super administrateur décide. Les numéros de compte ne s'affichent jamais en entier : seules les empreintes sont comparées."
        actions={
          <AdminButton
            href={`/fr/${adminPrefix}/apporteurs/reprise-empreintes-iban`}
            variant="secondary"
          >
            Reprise des empreintes IBAN
          </AdminButton>
        }
      />
      {etat.secretAbsent ? (
        <p role="alert" className="admin-alert admin-alert-error">
          Le secret d&apos;empreinte n&apos;est pas posé sur l&apos;application : aucune demande ne
          peut s&apos;enregistrer ni se valider.
        </p>
      ) : null}
      {!etat.interrupteurAllume ? (
        <p role="status" className="admin-alert admin-alert-error">
          Le service est éteint : les demandes déjà reçues restent visibles, aucune ne se valide.
        </p>
      ) : null}
      <AdminCard as="section">
        <h2 className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-lg)] font-semibold">
          Demandes de changement de compte
        </h2>
        {lignes.length === 0 ? (
          <p className="text-[length:var(--text-admin-md)] text-[color:var(--color-admin-fg-muted)]">
            Aucune demande. Les demandes des apporteurs arrivent ici.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-[length:var(--text-admin-md)]">
              <thead>
                <tr className="text-[color:var(--color-admin-fg-muted)]">
                  <th className="py-2 pr-4">Demandée le</th>
                  <th className="pr-4">Compte</th>
                  <th className="pr-4">État</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {lignes.map((d) => (
                  <tr
                    key={d.id}
                    className="relative border-t border-[color:var(--color-admin-border)] hover:bg-[color:var(--color-admin-bg)]"
                  >
                    <td className="py-2 pr-4">{dateLisible(d.demandeeAt)}</td>
                    <td className="pr-4 [overflow-wrap:anywhere]">
                      {noms.has(d.apporteurId) ? (
                        <span className="block font-semibold">{noms.get(d.apporteurId)}</span>
                      ) : null}
                      compte se terminant par {d.fin4}
                    </td>
                    <td className="pr-4">
                      <span className="inline-flex flex-wrap gap-2">
                        <AdminBadge>{LIBELLE[d.statut] ?? d.statut}</AdminBadge>
                        {d.decidable ? <AdminBadge>À décider</AdminBadge> : null}
                      </span>
                    </td>
                    <td>
                      <Link
                        href={`${base}/${d.id}`}
                        data-ligne-lien
                        className="inline-flex min-h-[44px] items-center underline after:absolute after:inset-0 after:content-[''] focus-visible:after:outline focus-visible:after:outline-2"
                      >
                        Ouvrir la demande du {dateLisible(d.demandeeAt)}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </AdminCard>
    </AdminPageShell>
  );
}
