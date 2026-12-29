/**
 * Console V10 — Argent : les cinq onglets des commissions (liens `?statut=`, zéro JavaScript).
 * « Autres » nomme ses trois statuts (Reprises, Annulées, Retenues) quand il est ouvert.
 */
import Link from "next/link";

import { AdminFilterTabs } from "@/components/admin/ui/AdminFilterTabs";
import type { StatutCommissionApporteur } from "../../../../../../prisma/generated/client";
import {
  LIBELLE_AUTRES,
  ONGLETS_V10,
  ongletDe,
  sommeParOnglet,
  STATUTS_AUTRES,
  type ComptesParStatut,
} from "./regroupement";

const LIEN =
  "inline-flex min-h-[44px] shrink-0 items-center gap-2 whitespace-nowrap border-b-2 px-4 text-[length:var(--text-admin-md)] font-medium focus-visible:ring-2 focus-visible:ring-[color:var(--color-admin-ring)] focus-visible:outline-none";
const ACTIF = `${LIEN} border-[color:var(--color-admin-accent)] text-[color:var(--color-admin-fg-soft)]`;
const REPOS = `${LIEN} border-transparent text-[color:var(--color-admin-fg-muted)] hover:border-[color:var(--color-admin-border-strong)]`;
const NOMBRE =
  "rounded-full bg-[color:var(--color-admin-neutral-soft)] px-2 text-[length:var(--text-admin-xs)]";

export function OngletsCommissions({
  base,
  comptes,
  statutActif,
  dessin = false,
}: {
  /** Adresse de la page, sans paramètre. */
  base: string;
  comptes: ComptesParStatut;
  statutActif: StatutCommissionApporteur;
  /** Nouveau dessin : les onglets en pastilles foncées, comme sur les autres listes. */
  dessin?: boolean;
}): React.ReactElement {
  const actif = ongletDe(statutActif);
  const par = sommeParOnglet(comptes);
  return (
    <div className="flex flex-col gap-[var(--space-admin-2)]">
      {dessin ? (
        <nav aria-label="Commissions par état">
          <AdminFilterTabs
            current={actif}
            options={ONGLETS_V10.map((o) => ({
              value: o.cle,
              label: o.libelle,
              href: `${base}?statut=${o.cle}`,
              count: par[o.cle],
            }))}
          />
        </nav>
      ) : (
        <nav
          aria-label="Commissions par état"
          className="flex overflow-x-auto border-b border-[color:var(--color-admin-border)]"
        >
          {ONGLETS_V10.map((o) => (
            <Link
              key={o.cle}
              href={`${base}?statut=${o.cle}`}
              data-onglet={o.cle}
              data-compte={par[o.cle]}
              aria-current={actif === o.cle ? "page" : undefined}
              className={actif === o.cle ? ACTIF : REPOS}
            >
              {o.libelle}
              <span className={NOMBRE}>{par[o.cle]}</span>
            </Link>
          ))}
        </nav>
      )}
      {actif === "autres" ? (
        <nav
          aria-label="Détail des autres commissions"
          className="flex flex-wrap gap-[var(--space-admin-2)]"
        >
          {STATUTS_AUTRES.map((s) => (
            <Link
              key={s}
              href={`${base}?statut=${s}`}
              aria-current={statutActif === s ? "page" : undefined}
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-full border px-4 text-[length:var(--text-admin-md)] ${
                statutActif === s
                  ? "border-[color:var(--color-admin-accent)] font-medium"
                  : "border-[color:var(--color-admin-border)] text-[color:var(--color-admin-fg-muted)]"
              }`}
            >
              {LIBELLE_AUTRES[s]}
              <span className={NOMBRE}>{comptes[s]}</span>
            </Link>
          ))}
        </nav>
      ) : null}
    </div>
  );
}
