"use client";
// use-client: lecture d'un CSV côté client (file.text()), parsing en lignes de factures, puis importerFacturesHistoriqueAction — état local du rapport d'import.

/**
 * ImportFacturesHistoriqueForm — Reprise d'historique : import de factures
 * émises HORS système (avant Axion-IA) pour que dashboards et balance âgée
 * soient exhaustifs dès le jour 1.
 *
 * CSV attendu (1re ligne = en-têtes ; séparateur `,` ou `;` auto-détecté) :
 *   numero, date_emission (AAAA-MM-JJ), client_nom, montant_ht (€),
 *   montant_ttc (€, optionnel), statut (emise|payee), activite (optionnel),
 *   regime_tva (optionnel)
 *
 * Les montants € sont convertis en centimes côté client. Les numéros AXI-FACT/
 * AXI-AVO sont refusés par le serveur (séquence légale) ; les doublons sont
 * ignorés (import idempotent). Zéro appel DB côté client.
 */

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { importerFacturesHistoriqueAction } from "@/server/actions/qualiopi/facturation-hub";
import { parseCsv } from "./import-factures-csv";

export function ImportFacturesHistoriqueForm(): React.ReactElement {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [parseErrors, setParseErrors] = useState<string[]>([]);
  const [rapport, setRapport] = useState<{ importees: number; ignorees: number } | null>(null);

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    setFile(e.target.files?.[0] ?? null);
    setError(null);
    setParseErrors([]);
    setRapport(null);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setParseErrors([]);
    setRapport(null);
    if (!file) {
      setError("Sélectionnez un fichier CSV.");
      return;
    }
    startTransition(async () => {
      let content: string;
      try {
        content = await file.text();
      } catch {
        setError("Impossible de lire le fichier.");
        return;
      }
      const { factures, erreurs } = parseCsv(content);
      setParseErrors(erreurs);
      if (factures.length === 0) {
        setError("Aucune facture valide à importer.");
        return;
      }
      // Le serveur plafonne à 500 lignes par import : on l'annonce ici plutôt
      // qu'un rejet global après aller-retour.
      if (factures.length > 500) {
        setError(
          `${factures.length} lignes valides — l'import est limité à 500 lignes. Scindez le fichier.`,
        );
        return;
      }
      const res = await importerFacturesHistoriqueAction({ factures });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setRapport(res.data);
      router.refresh();
    });
  }

  const fileCls =
    "mt-1 block w-full text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg)] file:mr-4 file:rounded file:border-0 file:bg-[color:var(--color-admin-surface)] file:px-[var(--space-admin-3)] file:py-[var(--space-admin-2)] file:text-[length:var(--text-admin-sm)] file:font-medium file:text-[color:var(--color-admin-fg)]";

  return (
    <div className="rounded-[var(--radius-admin-md)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-paper)] p-[var(--space-admin-5)]">
      <form onSubmit={handleSubmit} className="space-y-[var(--space-admin-4)]">
        <div>
          <label
            htmlFor="import-factures-file"
            className="block text-[length:var(--text-admin-sm)] font-medium text-[color:var(--color-admin-fg)]"
          >
            Fichier CSV de factures historiques
          </label>
          <input
            id="import-factures-file"
            type="file"
            accept=".csv,.txt"
            onChange={handleFileChange}
            disabled={isPending}
            className={fileCls}
          />
          <p className="mt-1 text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
            Colonnes :{" "}
            <span className="font-mono">
              numero, date_emission (AAAA-MM-JJ), client_nom, montant_ht, montant_ttc, statut
              (emise|payee), activite, regime_tva
            </span>
            . Montants en euros. Séparateur <span className="font-mono">,</span> ou{" "}
            <span className="font-mono">;</span>. Max 500 lignes. Les numéros AXI-FACT/AXI-AVO sont
            refusés ; les doublons ignorés. La colonne <span className="font-mono">regime_tva</span>{" "}
            est facultative : <span className="font-mono">assujetti</span>,{" "}
            <span className="font-mono">exoneration</span> ou{" "}
            <span className="font-mono">franchise</span>. Indiquez-la pour une facture d’origine
            sans TVA.
          </p>
        </div>

        {error && (
          <p
            role="alert"
            className="text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-error)]"
          >
            {error}
          </p>
        )}

        <button type="submit" disabled={isPending || !file} className="admin-button">
          {isPending ? "Import en cours…" : "Importer les factures"}
        </button>
      </form>

      {parseErrors.length > 0 && (
        <div className="mt-[var(--space-admin-4)] rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)]">
          <p className="mb-[var(--space-admin-2)] text-[length:var(--text-admin-xs)] font-semibold tracking-wide text-[color:var(--color-admin-warning)] uppercase">
            Lignes ignorées ({parseErrors.length})
          </p>
          <ul className="space-y-1">
            {parseErrors.slice(0, 20).map((er, i) => (
              <li
                key={i}
                className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]"
              >
                {er}
              </li>
            ))}
            {parseErrors.length > 20 && (
              <li className="text-[length:var(--text-admin-xs)] text-[color:var(--color-admin-fg-muted)]">
                … et {parseErrors.length - 20} autre{parseErrors.length - 20 > 1 ? "s" : ""}.
              </li>
            )}
          </ul>
        </div>
      )}

      {rapport && (
        <div className="mt-[var(--space-admin-4)] rounded-[var(--radius-admin-sm)] border border-[color:var(--color-admin-border)] bg-[color:var(--color-admin-surface)] p-[var(--space-admin-4)]">
          <p className="text-[length:var(--text-admin-sm)]">
            <span className="font-semibold text-[color:var(--color-admin-success)]">
              {rapport.importees}
            </span>{" "}
            importée{rapport.importees > 1 ? "s" : ""} ·{" "}
            <span className="text-[color:var(--color-admin-fg-muted)]">
              {rapport.ignorees} ignorée{rapport.ignorees > 1 ? "s" : ""} (doublons)
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
