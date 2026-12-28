"use client";
// use-client: saisie du montant accordé des dossiers qui n'en ont pas — état local + useTransition + enregistrerMontantAccordeAction.

/**
 * Dossiers dont l'accord est enregistré sans son montant (réponse par le lien de suivi, ou date de
 * l'accord saisie seule). Tant qu'il manque, les parts suivent le montant demandé. Un dossier dont le
 * montant est enregistré mais dont le recalcul des parts a échoué reste ici, pour le relancer.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { enregistrerMontantAccordeAction } from "@/server/actions/qualiopi/facturation-hub";
import { eurosVersCentimes } from "@/components/admin/qualiopi/montant-euros";

export interface DossierSansMontantAccorde {
  id: string;
  client: string | null;
  financeur: string | null;
  montantDemandeCents: number | null;
}

function eur(cents: number): string {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(cents / 100);
}

export function MontantsAccordesASaisir({
  dossiers,
  canWrite,
}: {
  dossiers: DossierSansMontantAccorde[];
  /** Le rôle courant peut-il écrire ? Sinon lecture seule. */
  canWrite: boolean;
}): React.ReactElement | null {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [saisies, setSaisies] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  // Le montant est enregistré, mais les parts du dossier n'ont pas suivi.
  const [avertissement, setAvertissement] = useState<string | null>(null);
  // Le serveur ne liste plus ces dossiers, leur montant étant enregistré : on garde leur ligne.
  const [aRecalculer, setARecalculer] = useState<
    ReadonlyArray<{ dossier: DossierSansMontantAccorde; cents: number }>
  >([]);
  const aSaisir = dossiers.filter((d) => !aRecalculer.some((r) => r.dossier.id === d.id));

  // Le dernier dossier complété quitte la liste : son résultat doit rester lisible.
  if (dossiers.length === 0 && aRecalculer.length === 0 && success === null) return null;

  /** Enregistre le montant ; rejoué avec le même montant, il relance le recalcul des parts. */
  function envoyer(dossier: DossierSansMontantAccorde, cents: number, rejeu = false): void {
    setError(null);
    setSuccess(null);
    setAvertissement(null);
    startTransition(async () => {
      const res = await enregistrerMontantAccordeAction({
        dossierId: dossier.id,
        montantAccordeCents: cents,
      });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      const echec = res.data.avertissement ?? null;
      setARecalculer((liste) => [
        ...liste.filter((r) => r.dossier.id !== dossier.id),
        ...(echec !== null ? [{ dossier, cents }] : []),
      ]);
      if (!rejeu) setSuccess(`Montant accordé enregistré : ${eur(cents)} HT.`);
      else if (echec === null) setSuccess("Parts du dossier recalculées.");
      setAvertissement(echec);
      router.refresh();
    });
  }

  function enregistrer(dossier: DossierSansMontantAccorde): void {
    const cents = eurosVersCentimes(saisies[dossier.id] ?? "");
    if (cents === null || cents <= 0) {
      setSuccess(null);
      setAvertissement(null);
      setError("Montant accordé invalide (euros, deux décimales au plus).");
      return;
    }
    envoyer(dossier, cents);
  }

  return (
    <section
      aria-label="Montants accordés à saisir"
      className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-4)]"
    >
      <p className="text-[length:var(--text-admin-xs)] font-semibold tracking-wide text-[color:var(--color-admin-fg-muted)] uppercase">
        Montants accordés à saisir
      </p>
      {aSaisir.length > 0 && (
        <p className="mt-[var(--space-admin-1)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
          L&apos;accord du financeur est enregistré sans son montant. Reprenez le montant HT écrit
          sur l&apos;accord : les parts du dossier en dépendent.
        </p>
      )}
      <ul className="mt-[var(--space-admin-3)] space-y-[var(--space-admin-3)]">
        {aRecalculer.map(({ dossier: d, cents }) => (
          <li
            key={d.id}
            className="flex flex-wrap items-end gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]"
          >
            <span>
              {`${d.client ?? "Client non renseigné"} · ${d.financeur ?? "Financeur à identifier"} · accordé ${eur(cents)}`}
            </span>
            {canWrite && (
              <button
                type="button"
                onClick={() => envoyer(d, cents, true)}
                disabled={isPending}
                className="admin-button"
              >
                Recalculer les parts
              </button>
            )}
          </li>
        ))}
        {aSaisir.map((d) => {
          const nom = d.client ?? "Client non renseigné";
          return (
            <li
              key={d.id}
              className="flex flex-wrap items-end gap-[var(--space-admin-3)] text-[length:var(--text-admin-sm)]"
            >
              <span>
                {`${nom} · ${d.financeur ?? "Financeur à identifier"}`}
                {d.montantDemandeCents !== null ? ` · demandé ${eur(d.montantDemandeCents)}` : ""}
              </span>
              {canWrite && (
                <>
                  <input
                    type="text"
                    inputMode="decimal"
                    aria-label={`Montant accordé en euros HT, ${nom}`}
                    placeholder="Montant accordé (€ HT)"
                    value={saisies[d.id] ?? ""}
                    onChange={(e) => {
                      const { value } = e.target;
                      setSaisies((s) => ({ ...s, [d.id]: value }));
                    }}
                    disabled={isPending}
                    className="rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] px-[var(--space-admin-3)] py-[var(--space-admin-2)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)]"
                  />
                  <button
                    type="button"
                    onClick={() => enregistrer(d)}
                    disabled={isPending}
                    className="admin-button"
                  >
                    Enregistrer
                  </button>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {error && (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
        >
          {error}
        </p>
      )}
      {success && (
        <p
          role="status"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-success)]"
        >
          {success}
        </p>
      )}
      {avertissement && (
        <p
          role="alert"
          className="mt-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-warning-fg)]"
        >
          {avertissement}
        </p>
      )}
    </section>
  );
}
