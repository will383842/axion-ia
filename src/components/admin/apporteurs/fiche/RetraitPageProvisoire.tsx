// « Retirer la page et couper les demandes » (page provisoire, PR 9).
//
// Composant SERVEUR, sans JavaScript côté navigateur (comme `RetraitDuReseau`) : un formulaire HTML qui appelle
// `retirerPageEtCouperFormAction`, puis revient sur la fiche avec le message. Affiché seulement quand le dossier est
// signé ET qu'une page est liée (provisoire en ligne, ou définitive). Les contrôles sont refaits côté serveur.
// Texte de console, jamais public.

import { AdminCard } from "@/components/admin/ui";
import { retirerPageEtCouperFormAction } from "@/features/apporteurs-reseau/actions-retrait";
import { MESSAGE_POSTS_A_RETIRER } from "@/features/apporteurs-reseau/page-provisoire-retrait";

interface Props {
  readonly apporteurId: string;
  /** « provisoire » : en ligne avant « Ma page » ; « publiee » : la vraie page ; « retiree » ; « aucune ». */
  readonly etat: "provisoire" | "publiee" | "retiree" | "aucune";
  /** Adresse de la page, sans domaine (`/equipe/<slug>`), ou `null`. */
  readonly adresse: string | null;
}

const PETIT = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]";

const LIBELLE_ETAT: Record<Props["etat"], string> = {
  provisoire: "Page provisoire en ligne (avatar, prénom, lieu).",
  publiee: "Page validée en ligne.",
  retiree: "Page retirée.",
  aucune: "Aucune page.",
};

export function RetraitPageProvisoire({ apporteurId, etat, adresse }: Props) {
  if (etat === "aucune") return null;
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Page sur le site</h2>
      <p>
        {LIBELLE_ETAT[etat]}
        {adresse && etat !== "retiree" ? <> Adresse : {adresse}</> : null}
      </p>
      {etat === "retiree" ? null : (
        <details className="mt-[var(--space-admin-2)]">
          <summary className="cursor-pointer font-medium">
            Retirer la page et couper les demandes
          </summary>
          <form
            action={retirerPageEtCouperFormAction}
            className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <p>
              La page disparaît du site tout de suite (404), la carte est mise à jour et les
              demandes reçues ensuite restent chez Axion-IA.com. Les invitations à remplir « Ma page
              » sont révoquées. Le contrat ne change pas : ce n&apos;est ni un avertissement ni une
              sanction.
            </p>
            <label className="flex flex-col gap-1">
              <span>Motif</span>
              <select name="motif" className="admin-input" required defaultValue="">
                <option value="" disabled>
                  Choisir
                </option>
                <option value="demission">Démission</option>
                <option value="blocage">Blocage</option>
              </select>
            </label>
            <div>
              <button type="submit" className="admin-button-secondary">
                Retirer la page et couper les demandes
              </button>
            </div>
            <p className={PETIT}>{MESSAGE_POSTS_A_RETIRER}</p>
          </form>
        </details>
      )}
    </AdminCard>
  );
}
