// « Améliorer pour tous » un challenge publié (F-M3, 5-D5) : jamais une baisse, contrôlé par le serveur.

import { BoutonEnvoi } from "@/components/admin/apporteurs/BoutonEnvoi";
import { AdminCard } from "@/components/admin/ui";
import { appliquerAmeliorationAction } from "@/features/apporteurs-reseau/actions-primes-console";

const champ = "flex flex-col gap-1 text-[length:var(--text-admin-sm)]";

export function AmeliorerPourTous({
  challengeId,
  paliers,
}: {
  challengeId: string;
  paliers: ReadonlyArray<{ seuil: number; montantHtCents: number }>;
}) {
  const lignes = [...paliers, null, null];
  return (
    <AdminCard as="section">
      <details>
        <summary className="min-h-[44px] cursor-pointer content-center font-semibold">
          Améliorer pour tous
        </summary>
        <form
          action={appliquerAmeliorationAction}
          className="mt-[var(--space-admin-3)] flex max-w-xl flex-col gap-[var(--space-admin-3)]"
        >
          <input type="hidden" name="challengeId" value={challengeId} />
          <p>
            Ajoutez des niveaux ou des avantages. Rien ne peut baisser ni disparaître, et le
            règlement publié gagne seulement un paragraphe.
          </p>
          {lignes.map((p, i) => (
            <div key={i} className="flex flex-wrap gap-[var(--space-admin-3)]">
              <label className={champ}>
                Niveau {i + 1} : Journées
                <input
                  type="number"
                  name="seuil"
                  min={1}
                  defaultValue={p?.seuil ?? ""}
                  className="admin-input"
                />
              </label>
              <label className={champ}>
                Niveau {i + 1} : euros HT en tout
                <input
                  type="text"
                  inputMode="decimal"
                  name="montant"
                  defaultValue={p ? String(p.montantHtCents / 100) : ""}
                  className="admin-input"
                />
              </label>
            </div>
          ))}
          <label className={champ}>
            Paragraphe ajouté au règlement
            <textarea name="complement" required rows={4} className="admin-input" />
          </label>
          <div className="flex flex-wrap gap-[var(--space-admin-3)]">
            <label className={champ}>
              Nouveaux entrants depuis (facultatif)
              <input type="date" name="entrantsDepuis" className="admin-input" />
            </label>
            <label className={champ}>
              Jusqu&apos;au (facultatif)
              <input type="date" name="entrantsJusquAu" className="admin-input" />
            </label>
          </div>
          <label className={champ}>
            Motif (obligatoire)
            <input name="motif" required minLength={3} maxLength={300} className="admin-input" />
          </label>
          <label className="flex min-h-[44px] items-center gap-3">
            <input type="checkbox" name="confirmer" value="oui" required />
            <span>Je publie cette nouvelle version pour tous : elle ne se retire pas.</span>
          </label>
          <div>
            <BoutonEnvoi className="admin-button">Publier l&apos;amélioration</BoutonEnvoi>
          </div>
        </form>
      </details>
    </AdminCard>
  );
}
