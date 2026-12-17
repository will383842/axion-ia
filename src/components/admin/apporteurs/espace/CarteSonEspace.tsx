// IMP-25 : la carte « Son espace » de la fiche (console V10) : « Agir comme lui… » (motif obligatoire,
// 30 minutes, chaque geste au journal) et, pendant un emprunt, « Prolonger 30 min » et « Terminer
// l'emprunt ». « Voir son espace » (lecture seule) reste le bouton de l'en-tête (`LienVoirEspace`).
// Composant SERVEUR, formulaires simples (aucun JavaScript). Les contrôles sont refaits dans les
// commandes (`emprunt/commandes.ts`) : l'écran ne fait que proposer.

import { AdminCard } from "@/components/admin/ui";
import { MOTIFS_EMPRUNT } from "@/features/apporteurs-reseau/emprunt/motifs-emprunt";
import {
  ouvrirEmpruntEnActionAction,
  prolongerEmpruntAction,
  quitterEmpruntAction,
} from "@/features/apporteurs-reseau/emprunt/commandes";

export interface CarteSonEspaceProps {
  apporteurId: string;
  nomComplet: string;
  /** L'emprunt en cours ouvert par CET admin, ou `null`. */
  emprunt: { mode: "consultation" | "action"; expireA: number } | null;
}

/** « 14 h 30 », heure de Paris. */
export function heureEmprunt(expireA: number): string {
  const p = new Intl.DateTimeFormat("fr-FR", {
    timeZone: "Europe/Paris",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(expireA * 1000));
  const v = (t: string) => p.find((x) => x.type === t)?.value ?? "";
  return `${v("hour")} h ${v("minute")}`;
}

export function CarteSonEspace(p: CarteSonEspaceProps): React.JSX.Element {
  const nom = p.nomComplet || "cet apporteur";
  const enAction = p.emprunt?.mode === "action";
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-2)] font-semibold">Son espace</h2>
      <p className="mb-[var(--space-admin-3)] text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]">
        Le voir en lecture seule, ou agir comme lui pendant 30 minutes (chaque geste est inscrit au
        journal).
      </p>
      {p.emprunt ? (
        <div
          role="status"
          data-emprunt-en-cours
          className="mb-[var(--space-admin-3)] flex flex-wrap items-center gap-[var(--space-admin-2)]"
        >
          <p className="min-w-0 flex-1">
            <strong>Emprunt en cours :</strong>{" "}
            {enAction ? `vous agissez comme ${nom}` : `vous consultez l'espace de ${nom}`},
            jusqu&apos;à <strong>{heureEmprunt(p.emprunt.expireA)}</strong>.
          </p>
          <form action={prolongerEmpruntAction}>
            <input type="hidden" name="apporteurId" value={p.apporteurId} />
            <input type="hidden" name="versFiche" value="oui" />
            <button type="submit" className="admin-button-secondary min-h-[44px]">
              Prolonger 30 min
            </button>
          </form>
          <form action={quitterEmpruntAction}>
            <input type="hidden" name="apporteurId" value={p.apporteurId} />
            <button type="submit" className="admin-button-secondary min-h-[44px]">
              Terminer l&apos;emprunt
            </button>
          </form>
        </div>
      ) : null}
      <details data-agir-comme-lui>
        <summary className="admin-button-secondary inline-flex min-h-[44px] cursor-pointer items-center">
          Agir comme lui…
        </summary>
        <form
          action={ouvrirEmpruntEnActionAction}
          className="mt-[var(--space-admin-3)] flex flex-col gap-[var(--space-admin-2)]"
        >
          <input type="hidden" name="apporteurId" value={p.apporteurId} />
          <p>
            Vous entrez dans son espace et vous agissez à sa place.{" "}
            <strong>Chaque geste est inscrit au journal à votre nom.</strong>
          </p>
          <ul className="list-disc pl-5">
            <li>
              L&apos;emprunt dure 30 minutes. Vous pouvez le prolonger de 30 minutes, autant de fois
              que nécessaire.
            </li>
            <li>Un bandeau reste affiché pendant tout l&apos;emprunt.</li>
            <li>
              La signature du contrat et des avenants reste réservée à {nom}. Pour seulement
              regarder, utilisez « Voir son espace » (lecture seule).
            </li>
          </ul>
          <label className="flex flex-col gap-1">
            Motif (obligatoire)
            <select name="motif" required defaultValue="" className="admin-select min-h-[44px]">
              <option value="" disabled>
                Choisir…
              </option>
              {MOTIFS_EMPRUNT.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>
          <label className="flex items-start gap-[var(--space-admin-2)]">
            <input type="checkbox" name="confirmation" value="oui" required className="mt-1" />
            J&apos;ai compris : mes gestes sont inscrits au journal.
          </label>
          <div>
            <button type="submit" className="admin-button-secondary min-h-[44px]">
              Agir comme lui
            </button>
          </div>
        </form>
      </details>
    </AdminCard>
  );
}
