// Classer le dossier (non signé) / Remettre / Effacer le dossier (2026-10-07).
//
// Composant SERVEUR, sans JavaScript côté navigateur : des formulaires HTML qui appellent
// les actions serveur (`actions-retrait.ts`), puis reviennent sur la fiche avec le message.
// Le cliquet de taille de la console était plein ; les confirmations passent par des
// blocs `<details>` et des champs `required`. Les contrôles sont refaits côté serveur
// (`features/apporteurs-reseau/retrait.ts`) : l'écran ne fait que proposer.
// Composant À PART de `BlocsFiche.tsx` (une autre session y travaille).

import { adminPath } from "@/lib/admin-path";
import { AdminCard } from "@/components/admin/ui";
import {
  remettreDansLeReseauFormAction,
  retirerDuReseauFormAction,
  supprimerDefinitivementFormAction,
} from "@/features/apporteurs-reseau/actions-retrait";

interface Props {
  readonly apporteurId: string;
  /** « Prénom Nom », à retaper pour supprimer. */
  readonly nomComplet: string;
  /** Dossier sous contrat (`signe` ou `a_verifier`) : le classement n'est pas proposé. */
  readonly sousContrat: boolean;
  /** Date de retrait déjà formatée, ou `null` si la fiche est dans le réseau. */
  readonly retireLe: string | null;
  /** Date d'effacement déjà formatée, ou `null` : le dossier n'est pas effacé (plan 39-2). */
  readonly effaceLe?: string | null;
  /** `null` : suppression permise ; sinon la raison pour laquelle elle ne l'est pas. */
  readonly refusSuppression: string | null;
  /** Message de retour d'une action (`?retrait=` / `?retraitErreur=`). */
  readonly retour?: { readonly ok: boolean; readonly message: string } | null;
  /**
   * Ancre de « Résilier le contrat » sur la page, quand ce bloc existe (dossier signé).
   * Absente : le texte s'affiche sans lien (le dossier doit d'abord être tranché).
   */
  readonly resiliationHref?: string | null;
}

const PETIT = "text-[length:var(--text-admin-sm)] text-[color:var(--color-admin-fg-muted)]";

export function RetraitDuReseau({
  apporteurId,
  nomComplet,
  sousContrat,
  retireLe,
  effaceLe = null,
  refusSuppression,
  retour,
  resiliationHref = null,
}: Props) {
  return (
    <AdminCard as="section">
      <h2 className="mb-[var(--space-admin-3)] font-semibold">Place dans le réseau</h2>

      {sousContrat || refusSuppression ? (
        <p className={PETIT}>
          Demande RGPD :{" "}
          <a href={adminPath("fr", "conformite-rgpd")} className="underline">
            ouvrir Conformité RGPD
          </a>
        </p>
      ) : null}

      {retour ? (
        <p
          id="retour-retrait"
          role={retour.ok ? "status" : "alert"}
          className={`mb-[var(--space-admin-3)] scroll-mt-[var(--space-admin-6)] ${retour.ok ? "admin-alert admin-alert-success" : "admin-alert admin-alert-error"}`}
        >
          {retour.message}
        </p>
      ) : null}

      {effaceLe ? (
        <p>
          Dossier <strong>effacé</strong> le {effaceLe}. Les données personnelles et le contenu des
          pièces ont été effacés ; la ligne est gardée. Il ne peut pas être remis dans le réseau.
        </p>
      ) : retireLe ? (
        <form
          action={remettreDansLeReseauFormAction}
          className="flex flex-col gap-[var(--space-admin-2)]"
        >
          <input type="hidden" name="apporteurId" value={apporteurId} />
          <p>
            Dossier <strong>classé</strong> le {retireLe}. Le lien du dossier ne fonctionne plus.
            Rien n&apos;a été effacé.
          </p>
          <div>
            <button type="submit" className="admin-button-secondary">
              Remettre dans le réseau
            </button>
          </div>
          <p className={PETIT}>
            Un nouveau lien de dossier est créé. Aucun e-mail ne part maintenant. Si le premier lien
            a été envoyé il y a moins de 14 jours, le rappel automatique habituel peut partir
            ensuite, avec le nouveau lien.
          </p>
        </form>
      ) : sousContrat ? (
        <p className="admin-alert" role="note">
          <span>
            Contrat en cours : un dossier sous contrat ne peut pas être classé.{" "}
            {resiliationHref ? (
              <>
                Pour y mettre fin, utilisez{" "}
                <a href={resiliationHref} className="underline">
                  « Résilier le contrat »
                </a>{" "}
                (préavis de 30 jours, art. 11.1).
              </>
            ) : (
              "Le dossier doit d'abord être tranché dans l'onglet Dossier."
            )}{" "}
            Les commissions dues restent dues.
          </span>
        </p>
      ) : (
        <details>
          <summary className="cursor-pointer font-medium">Classer le dossier (non signé)</summary>
          <form
            action={retirerDuReseauFormAction}
            className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
          >
            <input type="hidden" name="apporteurId" value={apporteurId} />
            <p>
              Le dossier sortira des listes (onglet « Retirés » pour le revoir) et son lien sera
              désactivé. Rien n&apos;est effacé : pièces, commissions et autofactures restent.
            </p>
            <label className="flex flex-col gap-1">
              <span>Motif du classement (obligatoire)</span>
              <span className={PETIT}>Sans nom, adresse, téléphone ni coordonnées bancaires</span>
              <textarea
                name="motif"
                className="admin-input"
                required
                minLength={3}
                maxLength={500}
                rows={3}
              />
            </label>
            <div>
              <button type="submit" className="admin-button">
                Classer le dossier
              </button>
            </div>
          </form>
        </details>
      )}

      <div className="mt-[var(--space-admin-4)] border-t border-[color:var(--color-admin-border)] pt-[var(--space-admin-3)]">
        {effaceLe ? (
          <p className={PETIT}>Dossier effacé le {effaceLe}.</p>
        ) : refusSuppression ? (
          <p className={PETIT}>Effacement du dossier impossible — {refusSuppression}</p>
        ) : (
          <details>
            <summary className="cursor-pointer font-medium">Effacer le dossier</summary>
            <form
              action={supprimerDefinitivementFormAction}
              className="mt-[var(--space-admin-2)] flex flex-col gap-[var(--space-admin-2)]"
            >
              <input type="hidden" name="apporteurId" value={apporteurId} />
              <p>
                Les données personnelles du dossier et le contenu des pièces seront effacés. La
                ligne est gardée, datée, et la fiche candidat est conservée. Cette action ne peut
                pas être annulée.
              </p>
              <label className="flex flex-col gap-1">
                <span>
                  Pour confirmer, tapez le nom : <strong>{nomComplet}</strong>
                </span>
                <input
                  name="nomTape"
                  className="admin-input"
                  autoComplete="off"
                  maxLength={200}
                  required
                />
              </label>
              <label className="flex items-center gap-[var(--space-admin-2)]">
                <input type="checkbox" name="compris" value="oui" required />
                Je comprends que l&apos;effacement ne peut pas être annulé.
              </label>
              <div>
                <button type="submit" className="admin-button-danger">
                  Effacer le dossier
                </button>
              </div>
            </form>
          </details>
        )}
      </div>
    </AdminCard>
  );
}
